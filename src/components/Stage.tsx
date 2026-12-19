import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { NavDirection } from '../lib/activity'
import type { Translate } from '../lib/i18n'
import { isComplete, type RevealState } from '../lib/reveal'
import type { DeckRepository } from '../lib/storage'
import { RevealTimer } from '../lib/timer'
import type { Activity } from '../lib/types'
import { tilePosition } from '../lib/types'
import { Icon, type IconName } from './Icon'
import { ImageFrame } from './Media'

interface StageProps {
  activities: readonly Activity[]
  activity: Activity
  reveal: RevealState
  repo: DeckRepository
  t: Translate
  resetSignal: number
  onRevealTile: (activityId: string, tile: number) => void
  onRevealNext: (activityId: string) => void
  onRevealAll: (activityId: string) => void
  onUndo: (activityId: string) => void
  onReshuffle: (activityId: string) => void
  onRequestReset: (activityId: string) => void
  onNavigate: (fromId: string, direction: NavDirection) => void
  onExit: () => void
  onOpenHelp: () => void
}

type TimerUiState = 'idle' | 'running' | 'paused'

const isEditableTarget = (target: EventTarget | null): boolean => {
  if (!(target instanceof HTMLElement)) return false
  if (target.isContentEditable) return true
  return Boolean(target.closest('input, textarea, select, [contenteditable="true"]'))
}

const isNativeActivator = (target: EventTarget | null): boolean => {
  if (!(target instanceof HTMLElement)) return false
  return Boolean(target.closest('button, a[href], summary, input, select, textarea, [role="button"], [role="link"]'))
}

function ControlButton({
  icon,
  label,
  onClick,
  disabled = false,
  primary = false,
  pressed,
  title,
  testId,
}: {
  icon?: IconName
  label: string
  onClick: () => void
  disabled?: boolean
  primary?: boolean
  pressed?: boolean
  title?: string
  testId?: string
}) {
  return (
    <button
      type="button"
      className={`stage-btn${primary ? ' stage-btn-primary' : ''}`}
      onClick={onClick}
      disabled={disabled}
      aria-pressed={pressed}
      title={title}
      data-testid={testId}
    >
      {icon && <Icon name={icon} size={18} />}
      <span>{label}</span>
    </button>
  )
}

export function Stage({
  activities,
  activity,
  reveal,
  repo,
  t,
  resetSignal,
  onRevealTile,
  onRevealNext,
  onRevealAll,
  onUndo,
  onReshuffle,
  onRequestReset,
  onNavigate,
  onExit,
  onOpenHelp,
}: StageProps) {
  const stageRef = useRef<HTMLDivElement>(null)
  const tileRefs = useRef(new Map<number, HTMLButtonElement>())
  const pendingFocusRef = useRef<number | 'stage' | null>(null)
  const timerRef = useRef<RevealTimer | null>(null)
  const tickRef = useRef(onRevealNext)
  tickRef.current = onRevealNext
  const activityIdRef = useRef(activity.id)
  activityIdRef.current = activity.id

  const [showHint, setShowHint] = useState(false)
  const [showAnswer, setShowAnswer] = useState(false)
  const [timerState, setTimerState] = useState<TimerUiState>('idle')
  const [timerStarted, setTimerStarted] = useState(false)
  const [isFullscreen, setIsFullscreen] = useState(false)
  const [fallbackNotice, setFallbackNotice] = useState('')
  const [tabTile, setTabTile] = useState<number | null>(null)

  const { grid, order, revealed } = reveal
  const total = grid * grid
  const complete = isComplete(reveal)
  const revealedSet = useMemo(() => new Set(revealed), [revealed])
  const covered = useMemo(() => order.filter((tile) => !revealedSet.has(tile)), [order, revealedSet])
  const nextTile = covered[0] ?? null
  const effectiveTabTile = tabTile !== null && covered.includes(tabTile) ? tabTile : (covered[0] ?? null)
  const canRevealAnswer = activity.answer.trim().length > 0 || activity.description.trim().length > 0
  const currentIndex = activities.findIndex((item) => item.id === activity.id)
  const hasDeckNavigation = activities.length > 1

  const timerPausedByDialog = () => Boolean(document.querySelector('[role="dialog"][aria-modal="true"]'))

  // A new picture always starts with clues hidden and the timer idle.
  useEffect(() => {
    setShowHint(false)
    setShowAnswer(false)
    setTimerStarted(false)
    setTimerState('idle')
    setFallbackNotice('')
    setTabTile(null)
  }, [activity.id])

  // Timed mode: one timeout at a time. Any cleanup, completion or hidden tab
  // cancels it, so throttling cannot cause a burst of reveals.
  useEffect(() => {
    if (activity.mode !== 'timed') {
      setTimerState('idle')
      return
    }
    const timer = new RevealTimer(
      activity.intervalSeconds,
      () => {
        // Do not reveal while a confirmation or help dialog is covering the stage.
        if (timerPausedByDialog()) return
        tickRef.current(activityIdRef.current)
      },
      (state) => setTimerState(state),
    )
    timerRef.current = timer
    const handleVisibility = () => {
      if (document.hidden && timer.running) timer.pause()
    }
    document.addEventListener('visibilitychange', handleVisibility)
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility)
      timer.stop()
      timerRef.current = null
    }
  }, [activity.id, activity.mode, activity.intervalSeconds])

  // Completion or an explicit reset stops the timer without restarting it later.
  useEffect(() => {
    if (complete && timerRef.current) {
      timerRef.current.finish()
      setTimerState('idle')
    }
  }, [complete])

  useEffect(() => {
    if (resetSignal === 0) return
    timerRef.current?.stop()
    setTimerStarted(false)
    setTimerState('idle')
  }, [resetSignal])

  // Finish fullscreen if the stage unmounts.
  useEffect(() => {
    const onFullscreenChange = () => setIsFullscreen(Boolean(document.fullscreenElement))
    const node = stageRef.current
    document.addEventListener('fullscreenchange', onFullscreenChange)
    onFullscreenChange()
    return () => {
      document.removeEventListener('fullscreenchange', onFullscreenChange)
      const active = document.fullscreenElement
      if (active && node && (active === node || node.contains(active))) {
        void document.exitFullscreen().catch(() => undefined)
      }
    }
  }, [])

  // After a reveal, move focus to the next covered tile (or the stage if finished).
  useEffect(() => {
    const pending = pendingFocusRef.current
    if (pending === null) return
    pendingFocusRef.current = null
    if (pending === 'stage') {
      stageRef.current?.focus()
      return
    }
    const node = tileRefs.current.get(pending)
    node?.focus()
  }, [revealed.length, activity.id])

  const toggleFullscreen = useCallback(async () => {
    const node = stageRef.current
    if (!node) return
    if (document.fullscreenElement) {
      try {
        await document.exitFullscreen()
      } catch {
        setFallbackNotice(t('stage.fallbackDenied'))
      }
      return
    }
    if (document.fullscreenEnabled === false || typeof node.requestFullscreen !== 'function') {
      setFallbackNotice(t('stage.fallbackUnavailable'))
      return
    }
    try {
      await node.requestFullscreen()
    } catch {
      setFallbackNotice(t('stage.fallbackDenied'))
    }
  }, [t])

  const requestReset = useCallback(() => {
    timerRef.current?.pause()
    onRequestReset(activity.id)
  }, [activity.id, onRequestReset, timerRef])

  const handleTileClick = (tile: number) => {
    const nextRemaining =
      activity.mode === 'manual'
        ? order.find((candidate) => candidate !== tile && !revealedSet.has(candidate))
        : order.find((candidate) => candidate !== nextTile && !revealedSet.has(candidate))
    if (nextRemaining === undefined) {
      pendingFocusRef.current = 'stage'
      setTabTile(null)
    } else {
      pendingFocusRef.current = nextRemaining
      setTabTile(nextRemaining)
    }
    if (activity.mode === 'manual') onRevealTile(activity.id, tile)
    else onRevealNext(activity.id)
  }

  const handleArrow = useCallback((fromTile: number, key: string) => {
    const { row, column } = tilePosition(fromTile, grid)
    const delta =
      key === 'ArrowUp'
        ? { row: -1, column: 0 }
        : key === 'ArrowDown'
          ? { row: 1, column: 0 }
          : key === 'ArrowLeft'
            ? { row: 0, column: -1 }
            : { row: 0, column: 1 }
    let r = row + delta.row
    let c = column + delta.column
    while (r >= 1 && r <= grid && c >= 1 && c <= grid) {
      const candidate = (r - 1) * grid + (c - 1)
      if (!revealedSet.has(candidate)) {
        setTabTile(candidate)
        tileRefs.current.get(candidate)?.focus()
        return
      }
      r += delta.row
      c += delta.column
    }
  }, [grid, revealedSet])

  // Keyboard shortcuts. Inputs, editable fields and open dialogs are left alone.
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented) return
      if (document.querySelector('[role="dialog"][aria-modal="true"]')) return
      if (isEditableTarget(event.target)) return
      const target = event.target

      if (target instanceof HTMLElement && target.dataset.tile !== undefined && event.key.startsWith('Arrow')) {
        event.preventDefault()
        const tile = Number(target.dataset.tile)
        if (Number.isInteger(tile)) handleArrow(tile, event.key)
        return
      }
      if (event.key === 'Escape') {
        event.preventDefault()
        if (document.fullscreenElement) {
          void document.exitFullscreen().catch(() => setFallbackNotice(t('stage.fallbackDenied')))
        } else {
          onExit()
        }
        return
      }
      if (event.ctrlKey || event.metaKey || event.altKey) return

      if (event.key === ' ' || event.code === 'Space') {
        // Let focused buttons, tiles and links use their native activation.
        if (isNativeActivator(target)) return
        event.preventDefault()
        if (event.repeat) return
        onRevealNext(activity.id)
        return
      }
      if (event.repeat) return
      switch (event.key.toLowerCase()) {
        case 'n':
          event.preventDefault()
          onNavigate(activity.id, 'next')
          break
        case 'p':
          event.preventDefault()
          onNavigate(activity.id, 'previous')
          break
        case 'u':
          event.preventDefault()
          onUndo(activity.id)
          break
        case 'r':
          event.preventDefault()
          requestReset()
          break
        case 'h':
          event.preventDefault()
          setShowHint((value) => !value)
          break
        case 'a':
          event.preventDefault()
          if (canRevealAnswer) setShowAnswer((value) => !value)
          break
        case 'f':
          event.preventDefault()
          void toggleFullscreen()
          break
        default:
          break
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [activity.id, canRevealAnswer, grid, handleArrow, onExit, onNavigate, onRevealNext, onUndo, requestReset, revealedSet, t, toggleFullscreen])

  const timerStatusText = complete && timerStarted
    ? t('stage.timerComplete')
    : timerState === 'running'
      ? t('stage.timerRunning', { n: activity.intervalSeconds })
      : timerState === 'paused'
        ? t('stage.timerPaused')
        : t('stage.timerReady')

  const pictureLabel = activity.title.trim() || t('editor.untitled')

  return (
    <div
      ref={stageRef}
      className="stage"
      data-testid="stage"
      tabIndex={-1}
      aria-label={`Uncover stage: ${pictureLabel}`}
    >
      <header className="stage-bar">
        <button type="button" className="stage-btn stage-exit" onClick={onExit} aria-label={t('stage.exit')}>
          <Icon name="exit" size={18} />
          <span>{t('stage.exit')}</span>
        </button>
        <div className="stage-heading">
          <span className="stage-title">{pictureLabel}</span>
          <span className="stage-meta">
            {t('stage.pictureCount', { current: currentIndex + 1, total: activities.length })}
            <span aria-hidden="true"> · </span>
            <span data-testid="stage-progress">{t('stage.progress', { revealed: revealed.length, total })}</span>
          </span>
        </div>
        <div className="stage-bar-actions">
          <button
            type="button"
            className="stage-btn stage-icon-btn"
            onClick={() => void toggleFullscreen()}
            aria-label={isFullscreen ? t('stage.exitFullscreen') : t('stage.fullscreen')}
            title={isFullscreen ? t('stage.exitFullscreen') : t('stage.fullscreen')}
          >
            <Icon name={isFullscreen ? 'exitFullscreen' : 'fullscreen'} size={20} />
          </button>
          <button
            type="button"
            className="stage-btn stage-icon-btn"
            onClick={onOpenHelp}
            aria-label={t('nav.help')}
            title={t('nav.help')}
          >
            <Icon name="help" size={20} />
          </button>
        </div>
      </header>

      <main className="stage-middle">
        {activity.question.trim() && (
          <p className="stage-question" data-testid="stage-question">
            {activity.question}
          </p>
        )}
        <div className="stage-board-area">
          <ImageFrame
            image={activity.image}
            repo={repo}
            alt={t('stage.pictureAlt')}
            fit={activity.fit}
            t={t}
            className="stage-frame"
          >
            {(board) => (
              <div className="tile-layer" data-testid="tile-layer">
                {activity.mode === 'timed'
                  ? covered.map((tile) => {
                      const { row, column } = tilePosition(tile, grid)
                      const left = Math.round(((column - 1) * board.width) / grid)
                      const right = Math.round((column * board.width) / grid)
                      const top = Math.round(((row - 1) * board.height) / grid)
                      const bottom = Math.round((row * board.height) / grid)
                      return (
                        <div
                          key={tile}
                          className="tile tile-static"
                          aria-hidden="true"
                          style={{ left, top, width: right - left, height: bottom - top }}
                        />
                      )
                    })
                  : covered.map((tile) => {
                      const { row, column } = tilePosition(tile, grid)
                      const left = Math.round(((column - 1) * board.width) / grid)
                      const right = Math.round((column * board.width) / grid)
                      const top = Math.round(((row - 1) * board.height) / grid)
                      const bottom = Math.round((row * board.height) / grid)
                      const label =
                        activity.mode === 'manual'
                          ? t('stage.tileCoveredManual', { row, column })
                          : t('stage.tileCoveredRandom', { row, column })
                      return (
                        <button
                          key={tile}
                          type="button"
                          className="tile tile-button"
                          data-tile={tile}
                          data-testid={`tile-${tile}`}
                          aria-label={label}
                          tabIndex={tile === effectiveTabTile ? 0 : -1}
                          style={{ left, top, width: right - left, height: bottom - top }}
                          ref={(node) => {
                            if (node) tileRefs.current.set(tile, node)
                            else tileRefs.current.delete(tile)
                          }}
                          onFocus={() => setTabTile(tile)}
                          onClick={() => handleTileClick(tile)}
                        />
                      )
                    })}
              </div>
            )}
          </ImageFrame>

          {showAnswer && (
            <aside className="answer-panel" data-testid="answer-panel" aria-live="polite">
              <p className="panel-label">{t('stage.answerLabel')}</p>
              <p className="answer-text" data-testid="answer-text">
                {activity.answer.trim() || t('stage.answerEmpty')}
              </p>
              {activity.description.trim() && (
                <details className="description-details">
                  <summary>{t('stage.descriptionSummary')}</summary>
                  <p data-testid="description-text">{activity.description}</p>
                </details>
              )}
            </aside>
          )}

          {isFullscreen && (
            <span className="sr-only" role="status">
              {t('stage.exitFullscreen')}
            </span>
          )}
        </div>

        {showHint && activity.hint.trim() && (
          <p className="stage-hint" role="status" aria-label={t('stage.hintAria')} data-testid="stage-hint">
            <Icon name="hint" size={20} />
            <span>
              <strong>{t('stage.hintLabel')}: </strong>
              {activity.hint}
            </span>
          </p>
        )}

        {complete && (
          <p className="stage-complete" role="status" data-testid="stage-complete">
            <Icon name="check" size={18} />
            <span>{t('stage.complete')}</span>
          </p>
        )}
      </main>

      <footer className="stage-controls">
        <div className="control-row control-row-main">
          {activity.mode === 'timed' ? (
            <div className="timer-controls" role="group" aria-label={t('editor.modeTimed')}>
              {timerState === 'idle' && (
                <ControlButton
                  icon="play"
                  label={t('stage.startTimer')}
                  primary
                  disabled={complete}
                  testId="timer-start"
                  onClick={() => {
                    if (complete || activity.mode !== 'timed') return
                    setTimerStarted(true)
                    timerRef.current?.start()
                  }}
                />
              )}
              {timerState === 'running' && (
                <ControlButton
                  icon="pause"
                  label={t('stage.pauseTimer')}
                  testId="timer-pause"
                  onClick={() => timerRef.current?.pause()}
                />
              )}
              {timerState === 'paused' && (
                <ControlButton
                  icon="play"
                  label={t('stage.resumeTimer')}
                  primary
                  disabled={complete}
                  testId="timer-resume"
                  onClick={() => timerRef.current?.resume()}
                />
              )}
              {(timerState === 'running' || timerState === 'paused') && (
                <ControlButton
                  icon="stop"
                  label={t('stage.stopTimer')}
                  testId="timer-stop"
                  onClick={() => {
                    timerRef.current?.stop()
                    setTimerStarted(false)
                  }}
                />
              )}
              <span className="timer-status" aria-live="polite" data-testid="timer-status">
                {timerStatusText}
              </span>
            </div>
          ) : (
            <>
              <ControlButton
                icon="play"
                label={t('stage.revealNext')}
                primary
                disabled={complete}
                testId="reveal-next"
                onClick={() => onRevealNext(activity.id)}
              />
              <ControlButton
                icon="eye"
                label={t('stage.revealAll')}
                disabled={complete}
                testId="reveal-all"
                onClick={() => onRevealAll(activity.id)}
              />
            </>
          )}
          <ControlButton
            icon="undo"
            label={t('stage.undo')}
            disabled={revealed.length === 0}
            testId="undo"
            onClick={() => onUndo(activity.id)}
          />
          <ControlButton
            icon="reset"
            label={complete ? t('stage.replay') : t('stage.reset')}
            disabled={revealed.length === 0 && timerState === 'idle'}
            testId="reset"
            onClick={requestReset}
          />
          <ControlButton
            icon="shuffle"
            label={t('stage.reshuffle')}
            testId="reshuffle"
            onClick={() => onReshuffle(activity.id)}
          />
        </div>

        <div className="control-row control-row-secondary">
          <div className="control-group">
            <ControlButton
              icon="hint"
              label={showHint ? t('stage.hintHide') : t('stage.hintShow')}
              pressed={showHint}
              disabled={!activity.hint.trim()}
              testId="hint-toggle"
              onClick={() => setShowHint((value) => !value)}
            />
            <ControlButton
              icon="answer"
              label={showAnswer ? t('stage.answerHide') : t('stage.answerShow')}
              pressed={showAnswer}
              disabled={!canRevealAnswer}
              testId="answer-toggle"
              onClick={() => setShowAnswer((value) => !value)}
            />
          </div>
          <div className="control-group deck-nav">
            <button
              type="button"
              className="stage-btn stage-nav-btn"
              onClick={() => onNavigate(activity.id, 'previous')}
              disabled={!hasDeckNavigation}
              aria-label={t('stage.prev')}
              title={t('stage.prev')}
            >
              <Icon name="prev" size={20} />
              <span>{t('stage.prev')}</span>
            </button>
            <button
              type="button"
              className="stage-btn stage-nav-btn"
              onClick={() => onNavigate(activity.id, 'next')}
              disabled={!hasDeckNavigation}
              aria-label={t('stage.next')}
              title={t('stage.next')}
            >
              <span>{t('stage.next')}</span>
              <Icon name="next" size={20} />
            </button>
          </div>
        </div>
      </footer>

      <p className="sr-only" role="status" aria-live="polite" aria-atomic="true" data-testid="progress-announcer">
        {t('stage.progressAria', { revealed: revealed.length, total })}
      </p>

      {fallbackNotice && (
        <p className="stage-toast" role="status" data-testid="stage-toast">
          {fallbackNotice}
          <button type="button" onClick={() => setFallbackNotice('')} aria-label={t('common.dismiss')}>
            <Icon name="close" size={16} />
          </button>
        </p>
      )}
    </div>
  )
}
