import { newId } from './activity'
import {
  ACCEPTED_MIME_TYPES,
  MAX_BACKUP_BYTES,
  MAX_DECK_STORED_BYTES,
  MAX_PIXELS,
  MAX_STORED_IMAGE_BYTES,
  isImageProblem,
  readImageDimensions,
  sniffImageMime,
  validateImageHeader,
  type AcceptedMime,
} from './image'
import {
  GRID_SIZES,
  MAX_ACTIVITIES,
  MAX_INTERVAL_SECONDS,
  MIN_INTERVAL_SECONDS,
  SAMPLE_IDS,
  isGridSize,
  isRevealMode,
  isSampleId,
  type Activity,
  type ImageRef,
} from './types'
import { APP_VERSION } from './version'

export const BACKUP_FORMAT = 'uncover-deck'
export const BACKUP_VERSION = 1

export type BackupErrorCode =
  | 'error.importRead'
  | 'error.importJson'
  | 'error.importVersion'
  | 'error.importSchema'
  | 'error.importImage'
  | 'error.importLimit'

export interface BackupActivity {
  title: string
  image:
    | { kind: 'sample'; sampleId: string; width: number; height: number }
    | { kind: 'stored'; width: number; height: number; mime: AcceptedMime; size: number; data: string }
  question: string
  hint: string
  answer: string
  description: string
  grid: number
  mode: string
  intervalSeconds: number
  seed: number
  fit: 'contain' | 'cover'
  localiseSample: boolean
}

export interface DeckBackup {
  format: typeof BACKUP_FORMAT
  version: typeof BACKUP_VERSION
  appVersion: string
  exportedAt: string
  activities: BackupActivity[]
}

export interface ImportedDeck {
  activities: Activity[]
  images: Map<string, Blob>
  declaredName?: string
}

export type BackupParseResult =
  | { ok: true; deck: ImportedDeck; count: number }
  | { ok: false; code: BackupErrorCode }

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const isFiniteNumber = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value)

const isStringWithin = (value: unknown, max: number): value is string =>
  typeof value === 'string' && value.length <= max

export const bytesToBase64 = (bytes: Uint8Array): string => {
  let binary = ''
  const chunk = 0x8000
  for (let offset = 0; offset < bytes.length; offset += chunk) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + chunk))
  }
  return btoa(binary)
}

const BASE64_PATTERN = /^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/

export const base64ToBytes = (value: string): Uint8Array | null => {
  if (typeof value !== 'string' || value.length === 0 || value.length % 4 !== 0) return null
  if (!BASE64_PATTERN.test(value)) return null
  try {
    const binary = atob(value)
    const bytes = new Uint8Array(binary.length)
    for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i)
    return bytes
  } catch {
    return null
  }
}

const blobToBytes = async (blob: Blob): Promise<Uint8Array> => new Uint8Array(await blob.arrayBuffer())

/** Build a portable backup. It contains the teacher's images and text in plain base64. */
export const createBackup = async (
  activities: readonly Activity[],
  getImage: (key: string) => Promise<Blob | null>,
  now: Date = new Date(),
): Promise<DeckBackup> => {
  const ordered = activities.slice().sort((a, b) => a.order - b.order)
  const exported: BackupActivity[] = []
  for (const activity of ordered) {
    const base = {
      title: activity.title,
      question: activity.question,
      hint: activity.hint,
      answer: activity.answer,
      description: activity.description,
      grid: activity.grid,
      mode: activity.mode,
      intervalSeconds: activity.intervalSeconds,
      seed: activity.seed,
      fit: activity.fit,
      localiseSample: activity.localiseSample,
    }
    if (activity.image.kind === 'sample') {
      exported.push({
        ...base,
        image: {
          kind: 'sample',
          sampleId: activity.image.sampleId,
          width: activity.image.width,
          height: activity.image.height,
        },
      })
    } else {
      const blob = await getImage(activity.image.key)
      if (!blob) throw new Error('Missing image for backup')
      if (blob.size > MAX_STORED_IMAGE_BYTES) throw new Error('Image too large for backup')
      const bytes = await blobToBytes(blob)
      exported.push({
        ...base,
        image: {
          kind: 'stored',
          width: activity.image.width,
          height: activity.image.height,
          mime: activity.image.mime as AcceptedMime,
          size: blob.size,
          data: bytesToBase64(bytes),
        },
      })
    }
  }
  return {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    appVersion: APP_VERSION,
    exportedAt: now.toISOString(),
    activities: exported,
  }
}

export const serialiseBackup = (backup: DeckBackup): string => JSON.stringify(backup, null, 2)

const parseBackupActivity = (raw: unknown): BackupActivity | BackupErrorCode => {
  if (!isRecord(raw)) return 'error.importSchema'
  if (!isStringWithin(raw.title, 200)) return 'error.importSchema'
  if (raw.title.trim().length === 0) return 'error.importSchema'
  if (!isStringWithin(raw.question, 1000) || !isStringWithin(raw.hint, 600)) return 'error.importSchema'
  if (!isStringWithin(raw.answer, 600) || !isStringWithin(raw.description, 4000)) return 'error.importSchema'
  if (!isGridSize(raw.grid)) return 'error.importSchema'
  if (!isRevealMode(raw.mode)) return 'error.importSchema'
  if (!isFiniteNumber(raw.intervalSeconds) || raw.intervalSeconds < MIN_INTERVAL_SECONDS || raw.intervalSeconds > MAX_INTERVAL_SECONDS) {
    return 'error.importSchema'
  }
  if (!isFiniteNumber(raw.seed) || !Number.isInteger(raw.seed) || Math.abs(raw.seed) > 4294967295) return 'error.importSchema'
  if (raw.fit !== 'contain' && raw.fit !== 'cover') return 'error.importSchema'
  if (typeof raw.localiseSample !== 'boolean') return 'error.importSchema'
  if (!isRecord(raw.image)) return 'error.importSchema'

  const image = raw.image
  if (image.kind === 'sample') {
    if (!isSampleId(image.sampleId)) return 'error.importSchema'
    if (!isFiniteNumber(image.width) || !isFiniteNumber(image.height) || image.width <= 0 || image.height <= 0) {
      return 'error.importSchema'
    }
    return {
      title: raw.title,
      question: raw.question,
      hint: raw.hint,
      answer: raw.answer,
      description: raw.description,
      grid: raw.grid,
      mode: raw.mode,
      intervalSeconds: raw.intervalSeconds,
      seed: raw.seed,
      fit: raw.fit,
      localiseSample: image.sampleId !== undefined && raw.localiseSample,
      image: { kind: 'sample', sampleId: image.sampleId, width: image.width, height: image.height },
    }
  }

  if (image.kind !== 'stored') return 'error.importSchema'
  if (typeof image.mime !== 'string' || !(ACCEPTED_MIME_TYPES as readonly string[]).includes(image.mime)) {
    return 'error.importImage'
  }
  if (typeof image.data !== 'string' || image.data.length === 0) return 'error.importImage'
  if (!isFiniteNumber(image.width) || !isFiniteNumber(image.height) || !isFiniteNumber(image.size)) {
    return 'error.importSchema'
  }
  const dataUpperBound = Math.ceil(MAX_STORED_IMAGE_BYTES / 3) * 4
  if (image.data.length > dataUpperBound) return 'error.importImage'
  if (image.size <= 0 || image.size > MAX_STORED_IMAGE_BYTES) return 'error.importImage'
  if (image.width <= 0 || image.height <= 0 || image.width > 1920 || image.height > 1920) return 'error.importImage'
  if (image.width * image.height > MAX_PIXELS) return 'error.importImage'
  const bytes = base64ToBytes(image.data)
  if (!bytes) return 'error.importImage'
  const pure = validateImageHeader('backup', bytes, bytes.length, image.mime)
  if (isImageProblem(pure)) return 'error.importImage'
  const sniffed = sniffImageMime(bytes)
  const headerDimensions = sniffed ? readImageDimensions(bytes, sniffed) : null
  if (!sniffed || sniffed !== image.mime || !headerDimensions) return 'error.importImage'
  if (bytes.length !== image.size) return 'error.importImage'
  if (headerDimensions.width !== image.width || headerDimensions.height !== image.height) return 'error.importImage'
  return {
    title: raw.title,
    question: raw.question,
    hint: raw.hint,
    answer: raw.answer,
    description: raw.description,
    grid: raw.grid,
    mode: raw.mode,
    intervalSeconds: raw.intervalSeconds,
    seed: raw.seed,
    fit: raw.fit,
    localiseSample: false,
    image: {
      kind: 'stored',
      width: image.width,
      height: image.height,
      mime: sniffed,
      size: bytes.length,
      data: image.data,
    },
  }
}

/**
 * Validate the whole backup before returning anything. Any bad entry rejects
 * the entire document, so callers never apply a partially valid import.
 */
export const parseBackup = (text: string): BackupParseResult => {
  if (typeof text !== 'string' || text.length === 0 || text.length > MAX_BACKUP_BYTES) {
    return { ok: false, code: text.length > MAX_BACKUP_BYTES ? 'error.importLimit' : 'error.importRead' }
  }
  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch {
    return { ok: false, code: 'error.importJson' }
  }
  if (!isRecord(raw) || raw.format !== BACKUP_FORMAT) return { ok: false, code: 'error.importJson' }
  if (typeof raw.version !== 'number' || !Number.isInteger(raw.version)) return { ok: false, code: 'error.importVersion' }
  if (raw.version !== BACKUP_VERSION) return { ok: false, code: 'error.importVersion' }
  if (!Array.isArray(raw.activities)) return { ok: false, code: 'error.importSchema' }
  if (raw.activities.length === 0 || raw.activities.length > MAX_ACTIVITIES) return { ok: false, code: 'error.importSchema' }

  const parsed: BackupActivity[] = []
  let storedBytes = 0
  for (const item of raw.activities) {
    const result = parseBackupActivity(item)
    if (typeof result === 'string') return { ok: false, code: result }
    if (result.image.kind === 'stored') {
      storedBytes += result.image.size
      if (storedBytes > MAX_DECK_STORED_BYTES) return { ok: false, code: 'error.importLimit' }
    }
    parsed.push(result)
  }

  const now = Date.now()
  const images = new Map<string, Blob>()
  const activities: Activity[] = parsed.map((item, index) => {
    const id = newId('activity')
    let image: ImageRef
    if (item.image.kind === 'sample') {
      image = {
        kind: 'sample',
        sampleId: item.image.sampleId as Activity['image'] extends { sampleId: infer T } ? T : never,
        width: item.image.width,
        height: item.image.height,
      }
    } else {
      const bytes = base64ToBytes(item.image.data)
      if (!bytes) throw new Error('Base64 validation changed unexpectedly')
      const key = newId('img')
      images.set(key, new Blob([bytes.buffer as ArrayBuffer], { type: item.image.mime }))
      image = {
        kind: 'stored',
        key,
        width: item.image.width,
        height: item.image.height,
        mime: item.image.mime,
        size: item.image.size,
      }
    }
    return {
      id,
      title: item.title,
      image,
      question: item.question,
      hint: item.hint,
      answer: item.answer,
      description: item.description,
      grid: item.grid as Activity['grid'],
      mode: item.mode as Activity['mode'],
      intervalSeconds: Math.round(item.intervalSeconds),
      seed: Math.abs(item.seed) >>> 0,
      fit: item.fit,
      localiseSample: item.image.kind === 'sample' && item.localiseSample,
      order: index,
      createdAt: now,
      updatedAt: now,
    }
  })

  return { ok: true, deck: { activities, images }, count: activities.length }
}

export const backupFileSummary = (backup: DeckBackup): { pictures: number; storedImages: number } => ({
  pictures: backup.activities.length,
  storedImages: backup.activities.filter((activity) => activity.image.kind === 'stored').length,
})

export const BACKUP_LIMITS = {
  maxActivities: MAX_ACTIVITIES,
  maxBackupBytes: MAX_BACKUP_BYTES,
  gridSizes: GRID_SIZES,
  sampleIds: SAMPLE_IDS,
} as const
