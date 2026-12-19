export type TimerScheduler = (callback: () => void, delayMs: number) => unknown
export type TimerCanceller = (handle: unknown) => void

export interface TimerDeps {
  schedule?: TimerScheduler
  cancel?: TimerCanceller
}

export type RevealTimerState = 'idle' | 'running' | 'paused'

/**
 * A small, testable auto-reveal timer. It schedules one timeout at a time and
 * always cancels it before pausing, stopping or firing again, so a throttled
 * or slept tab can never produce a burst of queued reveals.
 */
export class RevealTimer {
  #handle: unknown = null
  #state: RevealTimerState = 'idle'
  readonly #schedule: TimerScheduler
  readonly #cancel: TimerCanceller
  readonly #intervalMs: number
  readonly #onTick: () => void
  readonly #onStateChange: (state: RevealTimerState) => void

  constructor(intervalSeconds: number, onTick: () => void, onStateChange: (state: RevealTimerState) => void = () => {}, deps: TimerDeps = {}) {
    const seconds = Number.isFinite(intervalSeconds) ? intervalSeconds : 6
    this.#intervalMs = Math.max(3, Math.min(30, seconds)) * 1000
    this.#onTick = onTick
    this.#onStateChange = onStateChange
    this.#schedule = deps.schedule ?? ((callback, delay) => globalThis.setTimeout(callback, delay))
    this.#cancel = deps.cancel ?? ((handle) => globalThis.clearTimeout(handle as ReturnType<typeof setTimeout>))
  }

  get state(): RevealTimerState {
    return this.#state
  }

  get running(): boolean {
    return this.#state === 'running'
  }

  #setState(state: RevealTimerState): void {
    if (this.#state === state) return
    this.#state = state
    this.#onStateChange(state)
  }

  #clear(): void {
    if (this.#handle !== null) {
      this.#cancel(this.#handle)
      this.#handle = null
    }
  }

  #arm(): void {
    this.#clear()
    this.#handle = this.#schedule(() => {
      this.#handle = null
      if (this.#state !== 'running') return
      this.#onTick()
      // The callback may have paused or stopped the timer.
      if (this.#state === 'running') this.#arm()
    }, this.#intervalMs)
  }

  start(): void {
    if (this.#state !== 'idle') return
    this.#setState('running')
    this.#arm()
  }

  pause(): void {
    if (this.#state !== 'running') return
    this.#clear()
    this.#setState('paused')
  }

  resume(): void {
    if (this.#state !== 'paused') return
    this.#setState('running')
    this.#arm()
  }

  stop(): void {
    this.#clear()
    this.#setState('idle')
  }

  /** Finish after completion (or a reveal-all) without changing to idle messaging externally. */
  finish(): void {
    this.#clear()
    this.#state = 'idle'
  }
}
