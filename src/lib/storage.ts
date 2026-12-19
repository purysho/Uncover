import type { Activity } from './types'

/**
 * Storage contract. Metadata lives in one versioned record; image blobs are
 * stored under their own keys so deleting a deck entry can drop its picture.
 */
export interface DeckSnapshot {
  activities: Activity[]
}

export interface DeckRepository {
  readonly kind: 'indexeddb' | 'memory'
  /** True when this repository is only keeping changes in memory for the tab. */
  readonly memoryMode?: boolean
  load(): Promise<DeckSnapshot | null>
  save(snapshot: DeckSnapshot): Promise<void>
  putImage(key: string, blob: Blob): Promise<void>
  getImage(key: string): Promise<Blob | null>
  deleteImage(key: string): Promise<void>
  clear(): Promise<void>
  close(): void
}

export const DB_NAME = 'uncover-deck-v1'
export const DB_VERSION = 1
export const META_STORE = 'meta'
export const IMAGE_STORE = 'images'
export const META_KEY = 'snapshot'

const requestToPromise = <T>(request: IDBRequest<T>): Promise<T> =>
  new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error ?? new Error('IndexedDB request failed'))
  })

const transactionDone = (transaction: IDBTransaction): Promise<void> =>
  new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve()
    transaction.onerror = () => reject(transaction.error ?? new Error('IndexedDB transaction failed'))
    transaction.onabort = () => reject(transaction.error ?? new Error('IndexedDB transaction aborted'))
  })

/** In-memory implementation. Used when IndexedDB is missing or refuses to open. */
export class MemoryRepository implements DeckRepository {
  readonly kind = 'memory' as const
  readonly memoryMode = true
  #snapshot: DeckSnapshot | null = null
  readonly #images = new Map<string, Blob>()
  constructor(initial?: DeckSnapshot) {
    if (initial) this.#snapshot = { activities: initial.activities.map((item) => ({ ...item })) }
  }
  load(): Promise<DeckSnapshot | null> {
    return Promise.resolve(this.#snapshot ? { activities: this.#snapshot.activities.map((item) => ({ ...item })) } : null)
  }
  save(snapshot: DeckSnapshot): Promise<void> {
    this.#snapshot = { activities: snapshot.activities.map((item) => ({ ...item })) }
    return Promise.resolve()
  }
  putImage(key: string, blob: Blob): Promise<void> {
    this.#images.set(key, blob)
    return Promise.resolve()
  }
  getImage(key: string): Promise<Blob | null> {
    return Promise.resolve(this.#images.get(key) ?? null)
  }
  deleteImage(key: string): Promise<void> {
    this.#images.delete(key)
    return Promise.resolve()
  }
  clear(): Promise<void> {
    this.#snapshot = null
    this.#images.clear()
    return Promise.resolve()
  }
  close(): void {
    // Nothing to release.
  }
}

export class IndexedDbRepository implements DeckRepository {
  readonly kind = 'indexeddb' as const
  readonly #db: IDBDatabase

  constructor(db: IDBDatabase) {
    this.#db = db
  }

  static async open(factory: IDBFactory = indexedDB): Promise<IndexedDbRepository> {
    const request = factory.open(DB_NAME, DB_VERSION)
    request.onupgradeneeded = () => {
      const db = request.result
      if (!db.objectStoreNames.contains(META_STORE)) db.createObjectStore(META_STORE)
      if (!db.objectStoreNames.contains(IMAGE_STORE)) db.createObjectStore(IMAGE_STORE)
    }
    const db = await requestToPromise(request)
    db.onversionchange = () => db.close()
    return new IndexedDbRepository(db)
  }

  async load(): Promise<DeckSnapshot | null> {
    const transaction = this.#db.transaction(META_STORE, 'readonly')
    const result = await requestToPromise(transaction.objectStore(META_STORE).get(META_KEY))
    await transactionDone(transaction)
    if (typeof result !== 'object' || result === null) return null
    const candidate = result as Partial<DeckSnapshot>
    return Array.isArray(candidate.activities) ? { activities: candidate.activities } : null
  }

  async save(snapshot: DeckSnapshot): Promise<void> {
    const transaction = this.#db.transaction(META_STORE, 'readwrite')
    transaction.objectStore(META_STORE).put({ activities: snapshot.activities }, META_KEY)
    await transactionDone(transaction)
  }

  async putImage(key: string, blob: Blob): Promise<void> {
    const transaction = this.#db.transaction(IMAGE_STORE, 'readwrite')
    transaction.objectStore(IMAGE_STORE).put(blob, key)
    await transactionDone(transaction)
  }

  async getImage(key: string): Promise<Blob | null> {
    const transaction = this.#db.transaction(IMAGE_STORE, 'readonly')
    const result = await requestToPromise(transaction.objectStore(IMAGE_STORE).get(key))
    await transactionDone(transaction)
    return result instanceof Blob ? result : null
  }

  async deleteImage(key: string): Promise<void> {
    const transaction = this.#db.transaction(IMAGE_STORE, 'readwrite')
    transaction.objectStore(IMAGE_STORE).delete(key)
    await transactionDone(transaction)
  }

  async clear(): Promise<void> {
    const transaction = this.#db.transaction([META_STORE, IMAGE_STORE], 'readwrite')
    transaction.objectStore(META_STORE).clear()
    transaction.objectStore(IMAGE_STORE).clear()
    await transactionDone(transaction)
  }

  close(): void {
    this.#db.close()
  }
}

export type StorageFailureHandler = (error: unknown) => void

/**
 * Repository facade that guarantees a usable in-memory fallback. `memoryMode`
 * is true whenever the persistent repository is unavailable or a write failed.
 */
export class SafeRepository implements DeckRepository {
  kind: 'indexeddb' | 'memory'
  #persistent: DeckRepository | null
  #memory: MemoryRepository
  #onFailure: StorageFailureHandler | undefined
  memoryMode = false

  constructor(persistent: DeckRepository | null, onFailure?: StorageFailureHandler) {
    this.#persistent = persistent
    this.kind = persistent ? persistent.kind : 'memory'
    this.#memory = new MemoryRepository()
    this.#onFailure = onFailure
    this.memoryMode = persistent === null
  }

  static async open(onFailure?: StorageFailureHandler): Promise<SafeRepository> {
    if (typeof indexedDB === 'undefined') {
      onFailure?.(new Error('IndexedDB is unavailable'))
      return new SafeRepository(null, onFailure)
    }
    try {
      const persistent = await IndexedDbRepository.open()
      return new SafeRepository(persistent, onFailure)
    } catch (error) {
      onFailure?.(error)
      return new SafeRepository(null, onFailure)
    }
  }

  async #fallback(error: unknown): Promise<void> {
    this.memoryMode = true
    this.kind = 'memory'
    // Keep whatever is currently persisted in memory so the tab continues to work.
    const existing = this.#persistent ? await this.#loadPersisted().catch(() => null) : null
    const inMemory = await this.#memory.load()
    if (existing && !inMemory) await this.#memory.save(existing)
    this.#persistent = null
    this.#onFailure?.(error)
  }

  async #loadPersisted(): Promise<DeckSnapshot | null> {
    if (!this.#persistent) return this.#memory.load()
    return this.#persistent.load()
  }

  async load(): Promise<DeckSnapshot | null> {
    if (!this.#persistent) return this.#memory.load()
    return this.#persistent.load()
  }

  async save(snapshot: DeckSnapshot): Promise<void> {
    if (this.#persistent) {
      try {
        await this.#persistent.save(snapshot)
        return
      } catch (error) {
        await this.#fallback(error)
      }
    }
    await this.#memory.save(snapshot)
  }

  async putImage(key: string, blob: Blob): Promise<void> {
    if (this.#persistent) {
      try {
        await this.#persistent.putImage(key, blob)
        return
      } catch (error) {
        await this.#fallback(error)
      }
    }
    await this.#memory.putImage(key, blob)
  }

  async getImage(key: string): Promise<Blob | null> {
    if (this.#persistent) {
      try {
        return await this.#persistent.getImage(key)
      } catch (error) {
        await this.#fallback(error)
      }
    }
    return this.#memory.getImage(key)
  }

  async deleteImage(key: string): Promise<void> {
    if (this.#persistent) {
      try {
        await this.#persistent.deleteImage(key)
        return
      } catch (error) {
        await this.#fallback(error)
      }
    }
    await this.#memory.deleteImage(key)
  }

  async clear(): Promise<void> {
    if (this.#persistent) {
      try {
        await this.#persistent.clear()
        this.#memory = new MemoryRepository()
        return
      } catch (error) {
        await this.#fallback(error)
      }
    }
    await this.#memory.clear()
  }

  close(): void {
    this.#persistent?.close()
    this.#persistent = null
  }
}
