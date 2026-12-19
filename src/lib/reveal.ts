import type { GridSize } from './types'

export interface RevealState {
  grid: GridSize
  seed: number
  /** Seeded order of tile indices, fixed for the life of the activity seed. */
  order: readonly number[]
  revealed: readonly number[]
}

/** Mulberry32 — small, fast, deterministic and dependency free. */
export const makeRandom = (seed: number): (() => number) => {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let t = state
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export const normaliseSeed = (seed: number): number => {
  if (!Number.isFinite(seed)) return 1
  return Math.abs(Math.trunc(seed)) >>> 0
}

export const seededShuffle = (grid: GridSize, seed: number): number[] => {
  const random = makeRandom(normaliseSeed(seed))
  const tiles = Array.from({ length: grid * grid }, (_, index) => index)
  for (let i = tiles.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1))
    const a = tiles[i]
    const b = tiles[j]
    if (a === undefined || b === undefined) continue
    tiles[i] = b
    tiles[j] = a
  }
  return tiles
}

export const createReveal = (grid: GridSize, seed: number): RevealState => ({
  grid,
  seed: normaliseSeed(seed),
  order: seededShuffle(grid, seed),
  revealed: [],
})

export const isComplete = (state: RevealState): boolean =>
  state.revealed.length >= state.grid * state.grid

export const revealedCount = (state: RevealState): number => state.revealed.length

export const revealTile = (state: RevealState, tile: number): RevealState => {
  if (isComplete(state)) return state
  if (!Number.isInteger(tile) || tile < 0 || tile >= state.grid * state.grid) return state
  if (state.revealed.includes(tile)) return state
  return { ...state, revealed: [...state.revealed, tile] }
}

export const revealNext = (state: RevealState): RevealState => {
  const next = state.order.find((tile) => !state.revealed.includes(tile))
  return next === undefined ? state : revealTile(state, next)
}

export const revealAll = (state: RevealState): RevealState => {
  if (isComplete(state)) return state
  return { ...state, revealed: state.order.slice() }
}

export const undoReveal = (state: RevealState): RevealState => {
  if (state.revealed.length === 0) return state
  return { ...state, revealed: state.revealed.slice(0, -1) }
}

/** Reset keeps the seed, so replay follows the same sequence. */
export const resetReveal = (state: RevealState): RevealState => ({
  ...state,
  revealed: [],
})

/** Reshuffle keeps revealed tiles, but draws the remainder from a new order. */
export const reshuffleReveal = (state: RevealState, seed: number): RevealState => {
  const nextSeed = normaliseSeed(seed)
  const order = seededShuffle(state.grid, nextSeed)
  return { ...state, seed: nextSeed, order }
}

export const setRevealGrid = (state: RevealState, grid: GridSize, seed = state.seed): RevealState =>
  createReveal(grid, seed)
