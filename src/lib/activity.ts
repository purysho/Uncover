import { ACCEPTED_MIME_TYPES } from './image'
import type { Activity, GridSize, RevealMode } from './types'
import { isGridSize, isRevealMode, isSampleId, MAX_ACTIVITIES, MAX_INTERVAL_SECONDS, MIN_INTERVAL_SECONDS } from './types'

export const newId = (prefix: string): string => {
  const random = globalThis.crypto?.randomUUID?.()
  if (random) return `${prefix}-${random}`
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
}

export const newSeed = (): number => {
  const values = new Uint32Array(1)
  if (globalThis.crypto?.getRandomValues) {
    globalThis.crypto.getRandomValues(values)
    return (values[0] ?? 1) % 2_000_000_000 + 1
  }
  return Math.floor(Math.random() * 2_000_000_000) + 1
}

export const clampInterval = (seconds: number): number => {
  if (!Number.isFinite(seconds)) return 6
  return Math.min(MAX_INTERVAL_SECONDS, Math.max(MIN_INTERVAL_SECONDS, Math.round(seconds)))
}

export const sortByOrder = (activities: readonly Activity[]): Activity[] =>
  activities
    .slice()
    .sort((a, b) => a.order - b.order || a.createdAt - b.createdAt)
    .map((activity, index) => (activity.order === index ? activity : { ...activity, order: index }))

export const duplicateActivity = (
  source: Activity,
  order: number,
  copyImageKey: (key: string) => string,
): Activity => {
  const now = Date.now()
  const next: Activity = {
    ...source,
    id: newId('activity'),
    title: `${source.title} (copy)`,
    localiseSample: false,
    order,
    seed: newSeed(),
    createdAt: now,
    updatedAt: now,
  }
  if (source.image.kind === 'stored') {
    next.image = { ...source.image, key: copyImageKey(source.image.key) }
  }
  return next
}

export type NavDirection = 'next' | 'previous'

/** Previous and next wrap around the deck, so a two-picture lesson loops cleanly. */
export const adjacentActivityId = (
  ids: readonly string[],
  currentId: string | null,
  direction: NavDirection,
): string | null => {
  if (ids.length === 0) return null
  const index = currentId === null ? -1 : ids.indexOf(currentId)
  if (index < 0) return ids[0] ?? null
  const delta = direction === 'next' ? 1 : -1
  return ids[(index + delta + ids.length) % ids.length] ?? null
}

export const reorderActivities = (activities: readonly Activity[], id: string, delta: -1 | 1): Activity[] => {
  const sorted = sortByOrder(activities)
  const index = sorted.findIndex((activity) => activity.id === id)
  const target = index + delta
  if (index < 0 || target < 0 || target >= sorted.length) return sorted
  const current = sorted[index]
  const swap = sorted[target]
  if (!current || !swap) return sorted
  sorted[index] = swap
  sorted[target] = current
  return sorted.map((activity, order) => ({ ...activity, order }))
}

export const canAddActivities = (count: number): boolean => count < MAX_ACTIVITIES

export const describeActivity = (vars: { grid: string; mode: string }): string =>
  vars.grid.replace('{mode}', vars.mode)

export const validActivityShape = (value: Partial<Activity>): boolean =>
  typeof value.title === 'string' &&
  typeof value.question === 'string' &&
  typeof value.hint === 'string' &&
  typeof value.answer === 'string' &&
  typeof value.description === 'string' &&
  isGridSize(value.grid) &&
  isRevealMode(value.mode) &&
  typeof value.intervalSeconds === 'number' &&
  Number.isFinite(value.intervalSeconds) &&
  value.intervalSeconds >= MIN_INTERVAL_SECONDS &&
  value.intervalSeconds <= MAX_INTERVAL_SECONDS &&
  (value.fit === 'contain' || value.fit === 'cover') &&
  typeof value.seed === 'number' &&
  Number.isFinite(value.seed)

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

/** Runtime guard for records loaded from this app's own IndexedDB store. */
export const isStoredActivity = (value: unknown): value is Activity => {
  if (!isRecord(value) || !isRecord(value.image)) return false
  if (typeof value.id !== 'string' || value.id.length === 0 || value.id.length > 160) return false
  if (
    !isString(value.title) ||
    !isString(value.question) ||
    !isString(value.hint) ||
    !isString(value.answer) ||
    !isString(value.description) ||
    typeof value.localiseSample !== 'boolean' ||
    typeof value.order !== 'number' ||
    typeof value.createdAt !== 'number' ||
    typeof value.updatedAt !== 'number'
  ) {
    return false
  }
  if (
    !validActivityShape({
      title: value.title,
      question: value.question,
      hint: value.hint,
      answer: value.answer,
      description: value.description,
      grid: value.grid as GridSize,
      mode: value.mode as RevealMode,
      intervalSeconds: value.intervalSeconds as number,
      seed: value.seed as number,
      fit: value.fit as 'contain' | 'cover',
    })
  ) {
    return false
  }
  const image = value.image
  if (image.kind === 'sample') {
    return isSampleId(image.sampleId) && isPositiveSize(image.width) && isPositiveSize(image.height)
  }
  if (image.kind === 'stored') {
    return (
      typeof image.key === 'string' &&
      image.key.length > 0 &&
      image.key.length <= 160 &&
      typeof image.mime === 'string' &&
      (ACCEPTED_MIME_TYPES as readonly string[]).includes(image.mime) &&
      isPositiveSize(image.width) &&
      isPositiveSize(image.height) &&
      typeof image.size === 'number' &&
      image.size > 0
    )
  }
  return false
}

const isString = (value: unknown): value is string => typeof value === 'string'
const isPositiveSize = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value > 0 && value <= 100000

/** Drop corrupt stored records rather than letting them break the editor. */
export const sanitiseStoredActivities = (raw: unknown): Activity[] => {
  if (!Array.isArray(raw)) return []
  const valid = raw.filter(isStoredActivity).slice(0, MAX_ACTIVITIES)
  return sortByOrder(valid).map((activity, index) => ({ ...activity, order: index }))
}

export const activityGridLabel = (grid: GridSize): `${GridSize} × ${GridSize}` => `${grid} × ${grid}`
export type ModeLabelKey = 'editor.modeManual' | 'editor.modeRandom' | 'editor.modeTimed'
export const modeLabelKey = (mode: RevealMode): ModeLabelKey => {
  if (mode === 'random') return 'editor.modeRandom'
  if (mode === 'timed') return 'editor.modeTimed'
  return 'editor.modeManual'
}

export const gridSummaryKey = (grid: GridSize): `grid.${GridSize}` => `grid.${grid}`
