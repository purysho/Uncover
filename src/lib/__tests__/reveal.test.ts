import { describe, expect, it } from 'vitest'
import {
  createReveal,
  isComplete,
  resetReveal,
  reshuffleReveal,
  revealAll,
  revealNext,
  revealTile,
  undoReveal,
  seededShuffle,
} from '../reveal'
import { GRID_SIZES, gridTiles, type GridSize } from '../types'

describe('seeded shuffle', () => {
  it.each(GRID_SIZES)('produces one unique id per tile on a %ix%i grid', (grid) => {
    const order = seededShuffle(grid as GridSize, 42)
    expect(order).toHaveLength(grid * grid)
    expect(new Set(order).size).toBe(grid * grid)
    expect(order.slice().sort((a, b) => a - b)).toEqual(gridTiles(grid as GridSize))
  })

  it('is deterministic for the same seed and grid, across 200 seeds', () => {
    for (let seed = 1; seed <= 200; seed += 1) {
      expect(seededShuffle(4, seed)).toEqual(seededShuffle(4, seed))
      expect(createReveal(5, seed).order).toEqual(createReveal(5, seed).order)
    }
  })

  it('gives different orders for different seeds', () => {
    const orders = new Set<string>()
    for (let seed = 1; seed <= 25; seed += 1) orders.add(seededShuffle(4, seed).join(','))
    expect(orders.size).toBeGreaterThan(20)
  })

  it('normalises a non-finite seed instead of failing', () => {
    expect(Number.isFinite(createReveal(3, Number.NaN).seed)).toBe(true)
    expect(createReveal(3, -7).seed).toBe(7)
  })
})

describe('manual reveals', () => {
  it('reveals a chosen tile once and never counts it twice', () => {
    let state = createReveal(4, 7)
    state = revealTile(state, 5)
    state = revealTile(state, 5)
    state = revealTile(state, 2)
    state = revealTile(state, 2)
    expect(state.revealed).toEqual([5, 2])
  })

  it('ignores out-of-range and non-integer tiles', () => {
    const state = createReveal(2, 1)
    expect(revealTile(state, -1)).toBe(state)
    expect(revealTile(state, 4)).toBe(state)
    expect(revealTile(state, 1.5)).toBe(state)
    expect(revealTile(state, Number.NaN)).toBe(state)
  })
})

describe('random reveals', () => {
  it.each(GRID_SIZES)('reveals every tile exactly once on a %ix%i grid', (grid) => {
    let state = createReveal(grid as GridSize, 99)
    const seen: number[] = []
    for (let i = 0; i < grid * grid; i += 1) {
      const before = state.revealed.length
      state = revealNext(state)
      expect(state.revealed.length).toBe(before + 1)
      seen.push(state.revealed[state.revealed.length - 1] as number)
    }
    expect(seen).toHaveLength(grid * grid)
    expect(new Set(seen).size).toBe(grid * grid)
    expect(seen.slice().sort((a, b) => a - b)).toEqual(gridTiles(grid as GridSize))
    expect(seen).toEqual(state.order)
    expect(isComplete(state)).toBe(true)
  })

  it('reaches completion after every step, over 50 seeds on a 3x3 grid', () => {
    for (let seed = 1; seed <= 50; seed += 1) {
      let state = createReveal(3, seed)
      for (let i = 0; i < 9; i += 1) {
        expect(isComplete(state)).toBe(false)
        state = revealNext(state)
      }
      expect(isComplete(state)).toBe(true)
      expect(new Set(state.revealed).size).toBe(9)
    }
  })

  it('does nothing at completion', () => {
    let state = revealAll(createReveal(2, 4))
    const complete = state
    state = revealNext(state)
    expect(state).toBe(complete)
    expect(revealAll(state)).toBe(complete)
    expect(revealTile(state, 0)).toBe(complete)
    expect(state.revealed).toEqual(complete.revealed)
  })

  it('produces the same sequence for the same seed', () => {
    const run = (seed: number) => {
      let state = createReveal(4, seed)
      const picks: number[] = []
      for (let i = 0; i < 6; i += 1) {
        state = revealNext(state)
        picks.push(state.revealed[state.revealed.length - 1] as number)
      }
      return picks
    }
    for (let seed = 1; seed <= 100; seed += 1) expect(run(seed)).toEqual(run(seed))
  })
})

describe('undo, reset, replay and reshuffle', () => {
  it('undo restores the previous state and works after completion', () => {
    let state = revealAll(createReveal(3, 11))
    expect(isComplete(state)).toBe(true)
    state = undoReveal(state)
    expect(isComplete(state)).toBe(false)
    expect(state.revealed).toHaveLength(8)
    expect(state.order).toEqual(createReveal(3, 11).order)
    state = undoReveal(state)
    expect(state.revealed).toHaveLength(7)
  })

  it('ignores undo on an untouched grid', () => {
    const state = createReveal(2, 3)
    expect(undoReveal(state)).toBe(state)
  })

  it('reset keeps the seed and replay follows the same sequence', () => {
    let state = createReveal(4, 1234)
    for (let i = 0; i < 5; i += 1) state = revealNext(state)
    const firstRun = state.revealed.slice()
    state = resetReveal(state)
    expect(state.revealed).toEqual([])
    expect(state.seed).toBe(1234)
    expect(state.order).toEqual(createReveal(4, 1234).order)
    let replay = state
    for (let i = 0; i < 5; i += 1) replay = revealNext(replay)
    expect(replay.revealed).toEqual(firstRun)
  })

  it('reshuffle changes the order but keeps revealed tiles', () => {
    let state = createReveal(4, 5)
    state = revealTile(state, 1)
    state = revealTile(state, 9)
    const next = reshuffleReveal(state, 6)
    expect(next.seed).toBe(6)
    expect(next.revealed).toEqual([1, 9])
    expect(next.order).toEqual(seededShuffle(4, 6))
    expect(next.order).not.toEqual(state.order)
  })

  it('still exhausts the grid exactly once after a mid-way reshuffle', () => {
    let state = createReveal(4, 5)
    for (let i = 0; i < 6; i += 1) state = revealNext(state)
    state = reshuffleReveal(state, 77)
    for (let i = state.revealed.length; i < 16; i += 1) state = revealNext(state)
    expect(isComplete(state)).toBe(true)
    expect(new Set(state.revealed).size).toBe(16)
    state = revealNext(state)
    expect(state.revealed).toHaveLength(16)
  })
})

describe('revealAll', () => {
  it('reveals every tile in the seeded order', () => {
    const state = revealAll(createReveal(5, 8))
    expect(state.revealed).toEqual(state.order)
    expect(isComplete(state)).toBe(true)
  })
})
