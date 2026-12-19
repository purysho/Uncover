export const GRID_SIZES = [2, 3, 4, 5, 6] as const
export type GridSize = (typeof GRID_SIZES)[number]

export const REVEAL_MODES = ['manual', 'random', 'timed'] as const
export type RevealMode = (typeof REVEAL_MODES)[number]

export const SAMPLE_IDS = ['bicycle', 'apple', 'fire-engine'] as const
export type SampleId = (typeof SAMPLE_IDS)[number]

export const MAX_ACTIVITIES = 12
export const MIN_INTERVAL_SECONDS = 3
export const MAX_INTERVAL_SECONDS = 30

export type ImageRef =
  | { kind: 'sample'; sampleId: SampleId; width: number; height: number }
  | { kind: 'stored'; key: string; width: number; height: number; mime: string; size: number }

export interface Activity {
  id: string
  title: string
  image: ImageRef
  question: string
  hint: string
  answer: string
  description: string
  grid: GridSize
  mode: RevealMode
  intervalSeconds: number
  seed: number
  fit: 'contain' | 'cover'
  /** Built-in sample clues follow the interface language until a teacher edits them. */
  localiseSample: boolean
  order: number
  createdAt: number
  updatedAt: number
}

export const isGridSize = (value: unknown): value is GridSize =>
  typeof value === 'number' && (GRID_SIZES as readonly number[]).includes(value)

export const isRevealMode = (value: unknown): value is RevealMode =>
  typeof value === 'string' && (REVEAL_MODES as readonly string[]).includes(value)

export const isSampleId = (value: unknown): value is SampleId =>
  typeof value === 'string' && (SAMPLE_IDS as readonly string[]).includes(value)

export const gridTiles = (grid: GridSize): number[] =>
  Array.from({ length: grid * grid }, (_, index) => index)

export const tilePosition = (index: number, grid: GridSize) => ({
  row: Math.floor(index / grid) + 1,
  column: (index % grid) + 1,
})
