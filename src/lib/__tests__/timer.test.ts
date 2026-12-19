import { describe, expect, it } from 'vitest'
import { RevealTimer } from '../timer'

const fakeScheduler = () => {
  let nextId = 1
  const pending = new Map<number, { callback: () => void; delay: number }>()
  const schedule = (callback: () => void, delay: number) => {
    const id = nextId
    nextId += 1
    pending.set(id, { callback, delay })
    return id
  }
  const cancel = (handle: unknown) => {
    pending.delete(handle as number)
  }
  const fireAll = () => {
    const entries = Array.from(pending.entries())
    pending.clear()
    for (const [, entry] of entries) entry.callback()
  }
  const fireNext = () => {
    const first = pending.entries().next().value
    if (!first) throw new Error('No scheduled callback')
    pending.delete(first[0])
    first[1].callback()
  }
  return { schedule, cancel, pending, fireAll, fireNext }
}

describe('RevealTimer', () => {
  it('never starts on its own', () => {
    const scheduler = fakeScheduler()
    let ticks = 0
    new RevealTimer(5, () => (ticks += 1), undefined, scheduler)
    expect(scheduler.pending.size).toBe(0)
    scheduler.fireAll()
    expect(ticks).toBe(0)
  })

  it('schedules exactly one timeout at a time with the configured interval', () => {
    const scheduler = fakeScheduler()
    let ticks = 0
    const timer = new RevealTimer(7, () => (ticks += 1), undefined, scheduler)
    timer.start()
    expect(timer.running).toBe(true)
    expect(scheduler.pending.size).toBe(1)
    expect(Array.from(scheduler.pending.values())[0]?.delay).toBe(7000)
    scheduler.fireAll()
    expect(ticks).toBe(1)
    expect(scheduler.pending.size).toBe(1)
    scheduler.fireNext()
    expect(ticks).toBe(2)
    timer.stop()
    expect(scheduler.pending.size).toBe(0)
  })

  it('clamps intervals to the 3–30 second range', () => {
    const low = fakeScheduler()
    new RevealTimer(0.5, () => {}, undefined, low).start()
    expect(Array.from(low.pending.values())[0]?.delay).toBe(3000)
    const high = fakeScheduler()
    new RevealTimer(90, () => {}, undefined, high).start()
    expect(Array.from(high.pending.values())[0]?.delay).toBe(30000)
  })

  it('pauses, resumes and stops without leaking callbacks', () => {
    const scheduler = fakeScheduler()
    let ticks = 0
    const states: string[] = []
    const timer = new RevealTimer(4, () => (ticks += 1), (state) => states.push(state), scheduler)
    timer.start()
    timer.pause()
    expect(timer.state).toBe('paused')
    expect(scheduler.pending.size).toBe(0)
    scheduler.fireAll()
    expect(ticks).toBe(0)
    timer.resume()
    expect(scheduler.pending.size).toBe(1)
    scheduler.fireAll()
    expect(ticks).toBe(1)
    timer.stop()
    expect(timer.state).toBe('idle')
    expect(scheduler.pending.size).toBe(0)
    timer.resume()
    expect(timer.state).toBe('idle')
    expect(ticks).toBe(1)
    expect(states).toEqual(['running', 'paused', 'running', 'idle'])
  })

  it('ignores start while already running and pause while idle', () => {
    const scheduler = fakeScheduler()
    const timer = new RevealTimer(3, () => {}, undefined, scheduler)
    timer.pause()
    expect(timer.state).toBe('idle')
    timer.start()
    timer.start()
    expect(scheduler.pending.size).toBe(1)
  })

  it('does not schedule another reveal after the callback stops or finishes the timer', () => {
    const scheduler = fakeScheduler()
    let ticks = 0
    const timer: RevealTimer = new RevealTimer(3, () => {
      ticks += 1
      timer.stop()
    }, undefined, scheduler)
    timer.start()
    scheduler.fireAll()
    expect(ticks).toBe(1)
    expect(scheduler.pending.size).toBe(0)

    const finished = fakeScheduler()
    const second = new RevealTimer(3, () => second.finish(), undefined, finished)
    second.start()
    finished.fireAll()
    expect(finished.pending.size).toBe(0)
    second.resume()
    expect(second.state).toBe('idle')
  })
})
