import { describe, expect, it } from 'vitest'
import {
  adjacentActivityId,
  clampInterval,
  duplicateActivity,
  reorderActivities,
  sanitiseStoredActivities,
  sortByOrder,
} from '../activity'
import { makeSampleDeck, makeSampleActivity } from '../samples'
import { MemoryRepository, SafeRepository, type DeckRepository, type DeckSnapshot } from '../storage'

describe('deck navigation', () => {
  const ids = ['a', 'b', 'c']

  it('moves to the next and previous picture, wrapping around', () => {
    expect(adjacentActivityId(ids, 'a', 'next')).toBe('b')
    expect(adjacentActivityId(ids, 'c', 'next')).toBe('a')
    expect(adjacentActivityId(ids, 'a', 'previous')).toBe('c')
    expect(adjacentActivityId(ids, 'b', 'previous')).toBe('a')
  })

  it('handles an empty deck and a single picture', () => {
    expect(adjacentActivityId([], null, 'next')).toBeNull()
    expect(adjacentActivityId(['solo'], 'solo', 'next')).toBe('solo')
    expect(adjacentActivityId(ids, null, 'next')).toBe('a')
  })
})

describe('deck editing helpers', () => {
  it('reorders activities and keeps order values contiguous', () => {
    const deck = makeSampleDeck('en-GB')
    const moved = reorderActivities(deck, deck[2]?.id ?? '', -1)
    expect(moved.map((a) => a.title)).toEqual([deck[0]?.title, deck[2]?.title, deck[1]?.title])
    expect(moved.map((a) => a.order)).toEqual([0, 1, 2])
    expect(reorderActivities(deck, deck[0]?.id ?? '', -1).map((a) => a.id)).toEqual(deck.map((a) => a.id))
    expect(reorderActivities(deck, deck[2]?.id ?? '', 1).map((a) => a.id)).toEqual(deck.map((a) => a.id))
  })

  it('duplicates an activity with a new id, new seed and copied image key', () => {
    const source = {
      ...makeSampleActivity('apple', 0, 'en-GB'),
      image: { kind: 'stored' as const, key: 'img-old', width: 10, height: 10, mime: 'image/webp', size: 100 },
    }
    const copy = duplicateActivity(source, 1, (key) => `${key}-copy`)
    expect(copy.id).not.toBe(source.id)
    expect(copy.seed).not.toBe(source.seed)
    expect(copy.image.kind === 'stored' && copy.image.key).toBe('img-old-copy')
    expect(copy.order).toBe(1)
    expect(copy.localiseSample).toBe(false)
    expect(source.image.key).toBe('img-old')
  })

  it('clamps intervals and sorts by order', () => {
    expect(clampInterval(1)).toBe(3)
    expect(clampInterval(60)).toBe(30)
    expect(clampInterval(Number.NaN)).toBe(6)
    expect(clampInterval(7.4)).toBe(7)
    const deck = makeSampleDeck('en-GB').reverse()
    expect(sortByOrder(deck).map((a) => a.order)).toEqual([0, 1, 2])
  })
})

describe('stored record sanitising', () => {
  it('keeps valid records and drops corrupt ones', () => {
    const good = makeSampleDeck('en-GB')
    const bad = [
      null,
      { id: 'x' },
      { ...good[0], grid: 9 },
      { ...good[0], image: { kind: 'stored', key: 'k', width: 1, height: 1, mime: 'image/svg+xml', size: 10 } },
      { ...good[0], mode: 'magic' },
      { ...good[0], title: 5 },
    ]
    const result = sanitiseStoredActivities([...bad, ...good])
    expect(result.map((a) => a.id)).toEqual(good.map((a) => a.id))
    expect(result.map((a) => a.order)).toEqual([0, 1, 2])
    expect(sanitiseStoredActivities('nope')).toEqual([])
  })

  it('caps the number of stored activities at twelve', () => {
    const deck = Array.from({ length: 20 }, (_, i) => makeSampleActivity('apple', i, 'en-GB', `-${i}`))
    expect(sanitiseStoredActivities(deck)).toHaveLength(12)
  })
})

class FailingRepository implements DeckRepository {
  readonly kind = 'indexeddb' as const
  memoryMode = false
  stored: DeckSnapshot | null = null
  constructor(initial: DeckSnapshot | null = null) {
    this.stored = initial
  }
  load(): Promise<DeckSnapshot | null> {
    return Promise.resolve(this.stored)
  }
  save(): Promise<void> {
    return Promise.reject(new Error('QuotaExceededError'))
  }
  putImage(): Promise<void> {
    return Promise.reject(new Error('QuotaExceededError'))
  }
  getImage(): Promise<Blob | null> {
    return Promise.resolve(null)
  }
  deleteImage(): Promise<void> {
    return Promise.resolve()
  }
  clear(): Promise<void> {
    this.stored = null
    return Promise.resolve()
  }
  close(): void {}
}

describe('storage fallback', () => {
  it('stores and clears in memory', async () => {
    const repo = new MemoryRepository()
    const deck = makeSampleDeck('en-GB')
    await repo.save({ activities: deck })
    await repo.putImage('k', new Blob(['x']))
    expect((await repo.load())?.activities).toHaveLength(3)
    expect((await repo.getImage('k'))?.size).toBe(1)
    await repo.deleteImage('k')
    expect(await repo.getImage('k')).toBeNull()
    await repo.clear()
    expect(await repo.load()).toBeNull()
    expect(repo.memoryMode).toBe(true)
  })

  it('opens in memory mode when IndexedDB is unavailable', async () => {
    const failures: unknown[] = []
    const repo = await SafeRepository.open((error) => failures.push(error))
    expect(repo.kind).toBe('memory')
    expect(repo.memoryMode).toBe(true)
    await repo.save({ activities: makeSampleDeck('en-GB') })
    expect((await repo.load())?.activities).toHaveLength(3)
    expect(failures).toHaveLength(1)
  })

  it('falls back to memory on a write failure and keeps the latest change in the tab', async () => {
    const initial = { activities: makeSampleDeck('en-GB') }
    const failures: unknown[] = []
    const repo = new SafeRepository(new FailingRepository(initial), (error) => failures.push(error))
    expect(repo.memoryMode).toBe(false)
    const changed = [...initial.activities, makeSampleActivity('bicycle', 3, 'en-GB', '-new')]
    await repo.save({ activities: changed })
    expect(repo.memoryMode).toBe(true)
    expect(repo.kind).toBe('memory')
    expect(failures.length).toBe(1)
    // Changes made after the fallback remain readable for the rest of the session.
    const later = [...changed, makeSampleActivity('apple', 4, 'en-GB', '-later')]
    await repo.save({ activities: later })
    expect((await repo.load())?.activities).toHaveLength(5)
    await repo.putImage('key', new Blob(['abc']))
    expect((await repo.getImage('key'))?.size).toBe(3)
  })
})
