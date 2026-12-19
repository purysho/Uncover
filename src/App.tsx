import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AboutDialog } from './components/AboutDialog'
import { Dialog } from './components/Dialog'
import { Editor, type SaveState } from './components/Editor'
import { HelpDialog } from './components/HelpDialog'
import { Icon } from './components/Icon'
import { LogoMark, Wordmark } from './components/Logo'
import { Stage } from './components/Stage'
import {
  adjacentActivityId,
  duplicateActivity,
  gridSummaryKey,
  newId,
  newSeed,
  reorderActivities,
  sanitiseStoredActivities,
  sortByOrder,
} from './lib/activity'
import {
  createBackup,
  parseBackup,
  serialiseBackup,
  type ImportedDeck,
} from './lib/backup'
import {
  createTranslator,
  isLocale,
  localiseActivity,
  type Locale,
  type MessageKey,
  type Translate,
} from './lib/i18n'
import {
  ImageError,
  MAX_BACKUP_BYTES,
  MAX_DECK_STORED_BYTES,
  prepareImage,
  totalStoredBytes,
} from './lib/image'
import { applyWaitingUpdate, registerUncoverServiceWorker } from './lib/pwa'
import { createReveal, resetReveal, reshuffleReveal, revealAll, revealNext, revealTile, undoReveal, type RevealState } from './lib/reveal'
import { makeSampleDeck } from './lib/samples'
import { IndexedDbRepository, MemoryRepository, SafeRepository, type DeckRepository } from './lib/storage'
import { MAX_ACTIVITIES, type Activity, type GridSize, type ImageRef } from './lib/types'
import './style.css'

type Theme = 'light' | 'dark'
type Screen = 'editor' | 'stage'
type NoticeTone = 'info' | 'error'

interface NoticeState {
  messages: string[]
  tone: NoticeTone
}

type DialogState =
  | { type: 'grid'; id: string; from: GridSize; to: GridSize; count: number }
  | { type: 'delete'; id: string }
  | { type: 'clear' }
  | { type: 'import'; deck: ImportedDeck; name: string; count: number }
  | { type: 'reset'; id: string; count: number }

const readLocalStorage = (key: string): string | null => {
  try {
    return window.localStorage.getItem(key)
  } catch {
    return null
  }
}

const writeLocalStorage = (key: string, value: string): void => {
  try {
    window.localStorage.setItem(key, value)
  } catch {
    // Preferences are optional; the app still works when storage is blocked.
  }
}

const initialLocale = (): Locale => {
  const stored = readLocalStorage('uncover-locale-v1')
  if (isLocale(stored)) return stored
  const browser = typeof navigator === 'undefined' ? 'en' : navigator.language
  return browser.toLowerCase().startsWith('zh') ? 'zh-Hans' : 'en-GB'
}

const initialTheme = (): Theme => {
  const stored = readLocalStorage('uncover-theme-v1')
  if (stored === 'dark' || stored === 'light') return stored
  return typeof window.matchMedia === 'function' && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}

const titleFromFileName = (name: string, fallback: string): string => {
  const base = name
    .replace(/\.[^.]+$/, '')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  if (!base || /^image( \d+)?$/i.test(base) || /^clipboard/i.test(base) || /^blob$/i.test(base)) return fallback
  return base.slice(0, 80)
}

const storedImageKey = (image: ImageRef): string | null => (image.kind === 'stored' ? image.key : null)

export default function App() {
  const [locale, setLocale] = useState<Locale>(initialLocale)
  const t = useMemo<Translate>(() => createTranslator(locale), [locale])
  const [theme, setTheme] = useState<Theme>(initialTheme)
  const [hydrated, setHydrated] = useState(false)
  const [repo, setRepo] = useState<DeckRepository>(() => new MemoryRepository())
  const [activities, setActivities] = useState<Activity[]>([])
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [progressById, setProgressById] = useState<Record<string, RevealState>>({})
  const [screen, setScreen] = useState<Screen>('editor')
  const [saveState, setSaveState] = useState<SaveState>('saved')
  const [busy, setBusy] = useState(false)
  const [dialog, setDialog] = useState<DialogState | null>(null)
  const [helpOpen, setHelpOpen] = useState(false)
  const [aboutOpen, setAboutOpen] = useState(false)
  const [notice, setNotice] = useState<NoticeState | null>(null)
  const [resetSignal, setResetSignal] = useState(0)
  const [waitingUpdate, setWaitingUpdate] = useState<{ apply: () => void } | null>(null)

  const repoRef = useRef<DeckRepository>(repo)
  const activitiesRef = useRef<Activity[]>([])
  const progressRef = useRef<Record<string, RevealState>>({})
  const saveQueueRef = useRef<Promise<void>>(Promise.resolve())
  const orphanKeysRef = useRef<Set<string>>(new Set())
  const storageFailureRef = useRef<'unavailable' | 'write' | null>(null)
  const noticeTimerRef = useRef<number | null>(null)
  const addChainRef = useRef<Promise<void>>(Promise.resolve())
  const addPendingRef = useRef(0)
  const addFilesNowRef = useRef<(files: File[]) => Promise<void>>(async () => undefined)

  const showNotice = useCallback((messages: string[] | string, tone: NoticeTone = 'info') => {
    const list = Array.isArray(messages) ? messages : [messages]
    setNotice({ messages: list, tone })
    if (noticeTimerRef.current !== null) window.clearTimeout(noticeTimerRef.current)
    noticeTimerRef.current = tone === 'info' ? window.setTimeout(() => setNotice(null), 5000) : null
  }, [])

  useEffect(() => {
    return () => {
      if (noticeTimerRef.current !== null) window.clearTimeout(noticeTimerRef.current)
    }
  }, [])

  const commitActivities = useCallback((next: Activity[]) => {
    const sorted = sortByOrder(next)
    activitiesRef.current = sorted
    setActivities(sorted)
  }, [])

  const updateProgress = useCallback(
    (updater: (previous: Record<string, RevealState>) => Record<string, RevealState>) => {
      const next = updater(progressRef.current)
      progressRef.current = next
      setProgressById(next)
    },
    [],
  )

  const handleRepoFailure = useCallback((error: unknown) => {
    console.warn('Uncover storage fallback:', error)
    storageFailureRef.current = 'write'
    setSaveState('error')
  }, [])

  const flushOrphans = useCallback(async (target: DeckRepository, snapshot: Activity[]) => {
    for (const key of Array.from(orphanKeysRef.current)) {
      const stillUsed = snapshot.some((activity) => storedImageKey(activity.image) === key)
      if (stillUsed) continue
      try {
        await target.deleteImage(key)
        orphanKeysRef.current.delete(key)
      } catch {
        // The blob stays on the cleanup list and is retried after the next save.
      }
    }
  }, [])

  // All writes are serialised so an older snapshot can never overwrite a newer one.
  const enqueueSave = useCallback(
    (snapshot: Activity[], targetRepo?: DeckRepository) => {
      const target = targetRepo ?? repoRef.current
      setSaveState((previous) => (previous === 'error' ? 'error' : 'saving'))
      saveQueueRef.current = saveQueueRef.current.then(async () => {
        try {
          await target.save({ activities: snapshot })
          if (target === repoRef.current) {
            if (target.memoryMode) {
              setSaveState(storageFailureRef.current === 'write' ? 'error' : 'memory')
            } else {
              setSaveState('saved')
            }
          }
          await flushOrphans(target, snapshot)
        } catch (error) {
          handleRepoFailure(error)
        }
      })
    },
    [flushOrphans, handleRepoFailure],
  )

  // Hydrate the saved deck once. Any failure falls back to memory and is labelled.
  useEffect(() => {
    let cancelled = false
    const hydrate = async () => {
      let opened: SafeRepository
      try {
        opened = new SafeRepository(await IndexedDbRepository.open(), handleRepoFailure)
      } catch (error) {
        console.warn('Uncover: IndexedDB unavailable, using memory:', error)
        storageFailureRef.current = 'unavailable'
        opened = new SafeRepository(null, handleRepoFailure)
      }
      let loaded: Activity[] = []
      if (!opened.memoryMode) {
        try {
          const snapshot = await opened.load()
          loaded = sanitiseStoredActivities(snapshot?.activities)
        } catch (error) {
          console.warn('Uncover: could not read saved deck, using memory:', error)
          opened.close()
          storageFailureRef.current = 'unavailable'
          opened = new SafeRepository(null, handleRepoFailure)
        }
      }
      if (cancelled) {
        opened.close()
        return
      }
      repoRef.current = opened
      activitiesRef.current = loaded
      progressRef.current = {}
      setRepo(opened)
      setActivities(loaded)
      setProgressById({})
      setSelectedId(loaded[0]?.id ?? null)
      setSaveState(opened.memoryMode ? 'memory' : 'saved')
      setHydrated(true)
    }
    void hydrate()
    return () => {
      cancelled = true
    }
  }, [handleRepoFailure])

  useEffect(() => {
    if (!hydrated) return
    enqueueSave(activities, repo)
  }, [activities, hydrated, repo, enqueueSave])

  useEffect(() => {
    document.documentElement.lang = locale
    document.documentElement.dataset.theme = theme
    document.title = `Uncover · ${t('brand.tagline')}`
    writeLocalStorage('uncover-locale-v1', locale)
    writeLocalStorage('uncover-theme-v1', theme)
  }, [locale, theme, t])

  // Register the scoped service worker for web builds only.
  useEffect(() => {
    let dispose: (() => void) | null = null
    let cancelled = false
    void registerUncoverServiceWorker({
      onUpdate: (registration) => {
        if (cancelled) return
        setWaitingUpdate({ apply: () => applyWaitingUpdate(registration) })
      },
      onOfflineReady: () => {
        if (!cancelled) showNotice(t('sw.offline'), 'info')
      },
    }).then((cleanup) => {
      if (cancelled) cleanup?.()
      else dispose = cleanup
    })
    return () => {
      cancelled = true
      dispose?.()
    }
  }, [showNotice, t])

  const findActivity = (id: string): Activity | undefined =>
    activitiesRef.current.find((activity) => activity.id === id)

  const startPresentation = (id: string) => {
    if (!findActivity(id)) return
    setSelectedId(id)
    setDialog(null)
    setHelpOpen(false)
    setAboutOpen(false)
    setScreen('stage')
  }

  const seedSamples = (openStage: boolean) => {
    const deck = makeSampleDeck(locale)
    const first = deck[0]
    if (!first) return
    commitActivities(deck)
    updateProgress(() => ({}))
    setSelectedId(first.id)
    if (openStage) setScreen('stage')
  }

  const addFilesNow = async (files: File[]) => {
    const errors: string[] = []
    let working = activitiesRef.current.slice()
    let storedBytes = totalStoredBytes(working)
    let addedCount = 0
    let firstNewId: string | null = null

    for (const file of files) {
      const name = file.name || 'clipboard-image'
      if (working.length >= MAX_ACTIVITIES) {
        errors.push(t('error.deckFull', { name }))
        continue
      }
      try {
        const processed = await prepareImage(file, name)
        if (storedBytes + processed.bytes > MAX_DECK_STORED_BYTES) {
          errors.push(t('error.deckBudget', { name }))
          continue
        }
        const key = newId('img')
        try {
          await repoRef.current.putImage(key, processed.blob)
        } catch (error) {
          console.warn('Uncover: image save failed:', error)
          errors.push(t('error.storage', { name }))
          continue
        }
        storedBytes += processed.bytes
        const now = Date.now()
        const activity: Activity = {
          id: newId('activity'),
          title: titleFromFileName(name, t('editor.untitled')),
          image: {
            kind: 'stored',
            key,
            width: processed.width,
            height: processed.height,
            mime: processed.mime,
            size: processed.bytes,
          },
          question: '',
          hint: '',
          answer: '',
          description: '',
          grid: 4,
          mode: 'manual',
          intervalSeconds: 6,
          seed: newSeed(),
          fit: 'contain',
          localiseSample: false,
          order: working.length,
          createdAt: now,
          updatedAt: now,
        }
        working = [...working, activity]
        if (!firstNewId) firstNewId = activity.id
        addedCount += 1
      } catch (error) {
        if (error instanceof ImageError) {
          errors.push(t(error.code as MessageKey, { name: error.fileName, ...(error.vars ?? {}) }))
        } else {
          errors.push(t('error.processing', { name }))
        }
      }
    }

    if (addedCount > 0) {
      commitActivities(working)
      if (firstNewId) setSelectedId(firstNewId)
      if (errors.length === 0) showNotice(t('status.addedImages', { count: addedCount }), 'info')
    }
    if (errors.length > 0) showNotice(errors, 'error')
  }
  addFilesNowRef.current = addFilesNow

  const addFiles = useCallback(
    (files: File[]): Promise<void> => {
      addPendingRef.current += 1
      setBusy(true)
      const run = async () => {
        try {
          await addFilesNowRef.current(files)
        } finally {
          addPendingRef.current = Math.max(0, addPendingRef.current - 1)
          if (addPendingRef.current === 0) setBusy(false)
        }
      }
      addChainRef.current = addChainRef.current.then(run, run)
      return addChainRef.current
    },
    [],
  )

  const handlePasteUnavailable = useCallback(() => {
    showNotice(t('error.paste'), 'error')
  }, [showNotice, t])

  const handleImportFile = async (file: File) => {
    if (file.size > MAX_BACKUP_BYTES) {
      showNotice(t('error.importLimit'), 'error')
      return
    }
    let text: string
    try {
      text = await file.text()
    } catch {
      showNotice(t('error.backupReadFile'), 'error')
      return
    }
    const result = parseBackup(text)
    if (!result.ok) {
      showNotice(t(result.code as MessageKey), 'error')
      return
    }
    if (activitiesRef.current.length === 0) {
      await applyImport('replace', result.deck, file.name)
      return
    }
    setDialog({ type: 'import', deck: result.deck, name: file.name, count: result.count })
  }

  const applyImport = async (mode: 'add' | 'replace', deck: ImportedDeck, name: string) => {
    const current = activitiesRef.current
    if (mode === 'add' && current.length + deck.activities.length > MAX_ACTIVITIES) {
      showNotice(t('dialog.importOverflow', { max: MAX_ACTIVITIES, count: deck.activities.length }), 'error')
      return
    }
    const target = repoRef.current
    const writtenKeys: string[] = []
    try {
      for (const [key, blob] of deck.images) {
        await target.putImage(key, blob)
        writtenKeys.push(key)
      }
    } catch (error) {
      console.warn('Uncover: backup image write failed:', error)
      for (const key of writtenKeys) {
        try {
          await target.deleteImage(key)
        } catch {
          // Best-effort cleanup only.
        }
      }
      showNotice(t('error.importStorage'), 'error')
      return
    }

    const now = Date.now()
    if (mode === 'replace') {
      for (const activity of current) {
        const key = storedImageKey(activity.image)
        if (key) orphanKeysRef.current.add(key)
      }
      const replaced = deck.activities.map((activity, order) => ({ ...activity, order, createdAt: now, updatedAt: now }))
      commitActivities(replaced)
      updateProgress(() => ({}))
      setSelectedId(replaced[0]?.id ?? null)
      setDialog(null)
      showNotice(t('status.replaced', { count: deck.activities.length, name }), 'info')
    } else {
      const added = deck.activities.map((activity, index) => ({
        ...activity,
        order: current.length + index,
        createdAt: now,
        updatedAt: now,
      }))
      commitActivities([...current, ...added])
      setSelectedId(added[0]?.id ?? activitiesRef.current[0]?.id ?? null)
      setDialog(null)
      showNotice(t('status.importedAdded', { count: added.length, name }), 'info')
    }
  }

  const exportBackup = async () => {
    try {
      const target = repoRef.current
      const backup = await createBackup(activitiesRef.current, (key) => target.getImage(key))
      const blob = new Blob([serialiseBackup(backup)], { type: 'application/json' })
      const url = URL.createObjectURL(blob)
      const anchor = document.createElement('a')
      anchor.href = url
      anchor.download = `uncover-backup-${new Date().toISOString().slice(0, 10)}.json`
      anchor.style.display = 'none'
      document.body.appendChild(anchor)
      anchor.click()
      anchor.remove()
      window.setTimeout(() => URL.revokeObjectURL(url), 1500)
      showNotice(t('status.exported'), 'info')
    } catch (error) {
      console.warn('Uncover: export failed:', error)
      showNotice(t('error.export'), 'error')
    }
  }

  const retrySave = async () => {
    try {
      const fresh = new SafeRepository(await IndexedDbRepository.open())
      const current = repoRef.current
      for (const activity of activitiesRef.current) {
        if (activity.image.kind !== 'stored') continue
        const blob = await current.getImage(activity.image.key)
        if (!blob) throw new Error('Missing image while retrying save')
        await fresh.putImage(activity.image.key, blob)
      }
      await fresh.save({ activities: activitiesRef.current })
      if (fresh.memoryMode) {
        fresh.close()
        setSaveState('error')
        return
      }
      current.close()
      repoRef.current = fresh
      storageFailureRef.current = null
      setRepo(fresh)
      setSaveState('saved')
      setNotice(null)
    } catch (error) {
      console.warn('Uncover: retry save failed:', error)
      setSaveState('error')
    }
  }

  const updateActivity = (updated: Activity) => {
    const next = activitiesRef.current.map((activity) =>
      activity.id === updated.id
        ? {
            ...updated,
            localiseSample: updated.localiseSample && updated.image.kind === 'sample',
            updatedAt: Date.now(),
          }
        : activity,
    )
    commitActivities(next)
  }

  const applyGrid = (id: string, grid: GridSize) => {
    const activity = findActivity(id)
    if (!activity) return
    const nextSeed = activity.seed
    commitActivities(
      activitiesRef.current.map((item) =>
        item.id === id ? { ...item, grid, updatedAt: Date.now() } : item,
      ),
    )
    updateProgress((previous) => ({ ...previous, [id]: createReveal(grid, nextSeed) }))
    setResetSignal((value) => value + 1)
    setDialog(null)
  }

  const requestGridChange = (id: string, grid: GridSize) => {
    const activity = findActivity(id)
    if (!activity || activity.grid === grid) return
    const state = progressRef.current[id]
    if (state && state.revealed.length > 0) {
      setDialog({ type: 'grid', id, from: activity.grid, to: grid, count: state.revealed.length })
    } else {
      applyGrid(id, grid)
    }
  }

  const reshuffle = (id: string) => {
    const activity = findActivity(id)
    if (!activity) return
    const seed = newSeed()
    commitActivities(
      activitiesRef.current.map((item) => (item.id === id ? { ...item, seed, updatedAt: Date.now() } : item)),
    )
    updateProgress((previous) => {
      const base = previous[id] ?? createReveal(activity.grid, activity.seed)
      return { ...previous, [id]: reshuffleReveal(base, seed) }
    })
  }

  const moveActivity = (id: string, delta: -1 | 1) => {
    commitActivities(reorderActivities(activitiesRef.current, id, delta))
  }

  const duplicate = async (id: string) => {
    const list = activitiesRef.current
    if (list.length >= MAX_ACTIVITIES) return
    const source = findActivity(id)
    if (!source) return
    const display = localiseActivity(source, locale)
    let newKey: string | null = null
    if (source.image.kind === 'stored') {
      try {
        const blob = await repoRef.current.getImage(source.image.key)
        if (!blob) {
          showNotice(t('error.storage', { name: display.title }), 'error')
          return
        }
        newKey = newId('img')
        await repoRef.current.putImage(newKey, blob)
      } catch (error) {
        console.warn('Uncover: duplicate failed:', error)
        showNotice(t('error.storage', { name: display.title }), 'error')
        return
      }
    }
    const copy = duplicateActivity(display, list.length, () => newKey ?? '')
    commitActivities([...list, copy])
    setSelectedId(copy.id)
  }

  const applyDelete = (id: string) => {
    const list = activitiesRef.current
    const index = list.findIndex((activity) => activity.id === id)
    if (index < 0) {
      setDialog(null)
      return
    }
    const removed = list[index]
    const key = removed ? storedImageKey(removed.image) : null
    const remaining = list.filter((activity) => activity.id !== id)
    if (key) orphanKeysRef.current.add(key)
    commitActivities(remaining)
    updateProgress((previous) => {
      const next = { ...previous }
      delete next[id]
      return next
    })
    if (selectedId === id) {
      const neighbor = remaining[Math.min(index, remaining.length - 1)]
      setSelectedId(neighbor?.id ?? null)
    }
    setDialog(null)
  }

  const revealFor = (id: string): { activity: Activity; state: RevealState } | null => {
    const activity = findActivity(id)
    if (!activity) return null
    return { activity, state: progressRef.current[id] ?? createReveal(activity.grid, activity.seed) }
  }

  const handleRevealTile = useCallback(
    (id: string, tile: number) => {
      updateProgress((previous) => {
        const entry = revealFor(id)
        if (!entry) return previous
        const base = previous[id] ?? entry.state
        const next = revealTile(base, tile)
        return next === base ? previous : { ...previous, [id]: next }
      })
    },
    // revealFor reads refs only, so it does not need to be a dependency.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [updateProgress],
  )

  const handleRevealNext = useCallback(
    (id: string) => {
      updateProgress((previous) => {
        const entry = revealFor(id)
        if (!entry) return previous
        const base = previous[id] ?? entry.state
        const next = revealNext(base)
        return next === base ? previous : { ...previous, [id]: next }
      })
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [updateProgress],
  )

  const handleRevealAll = useCallback(
    (id: string) => {
      updateProgress((previous) => {
        const entry = revealFor(id)
        if (!entry) return previous
        const base = previous[id] ?? entry.state
        return { ...previous, [id]: revealAll(base) }
      })
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [updateProgress],
  )

  const handleUndo = useCallback(
    (id: string) => {
      updateProgress((previous) => {
        const entry = revealFor(id)
        if (!entry) return previous
        const base = previous[id] ?? entry.state
        return { ...previous, [id]: undoReveal(base) }
      })
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [updateProgress],
  )

  const requestReset = useCallback(
    (id: string) => {
      const entry = revealFor(id)
      if (!entry) return
      if (entry.state.revealed.length === 0) {
        updateProgress((previous) => ({ ...previous, [id]: resetReveal(entry.state) }))
        setResetSignal((value) => value + 1)
        return
      }
      setDialog({ type: 'reset', id, count: entry.state.revealed.length })
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [updateProgress],
  )

  const applyReset = (id: string) => {
    const entry = revealFor(id)
    if (entry) {
      updateProgress((previous) => ({ ...previous, [id]: resetReveal(entry.state) }))
      setResetSignal((value) => value + 1)
    }
    setDialog(null)
  }

  const handleNavigate = useCallback((fromId: string, direction: 'next' | 'previous') => {
    const ids = activitiesRef.current.map((activity) => activity.id)
    const nextId = adjacentActivityId(ids, fromId, direction)
    if (nextId && nextId !== fromId) setSelectedId(nextId)
  }, [])

  const selectedActivity = activities.find((activity) => activity.id === selectedId) ?? activities[0] ?? null
  const stageActivity = screen === 'stage' ? selectedActivity : null
  const showStage = stageActivity !== null
  const stageReveal = stageActivity
    ? (progressById[stageActivity.id] ?? createReveal(stageActivity.grid, stageActivity.seed))
    : null

  const importFits = dialog?.type === 'import' ? activities.length + dialog.count <= MAX_ACTIVITIES : false

  const renderDialog = () => {
    if (!dialog) return null
    if (dialog.type === 'grid') {
      const activity = activities.find((item) => item.id === dialog.id)
      return (
        <Dialog title={t('dialog.gridTitle')} onCancel={() => setDialog(null)}>
          <p>
            {t('dialog.gridBody', {
              from: t(gridSummaryKey(dialog.from)),
              to: t(gridSummaryKey(dialog.to)),
              count: dialog.count,
            })}
          </p>
          {activity && <p className="dialog-context">{localiseActivity(activity, locale).title || t('editor.untitled')}</p>}
          <div className="dialog-actions">
            <button type="button" className="btn btn-secondary" onClick={() => setDialog(null)} data-autofocus>
              {t('common.cancel')}
            </button>
            <button type="button" className="btn btn-primary" onClick={() => applyGrid(dialog.id, dialog.to)}>
              {t('dialog.gridConfirm')}
            </button>
          </div>
        </Dialog>
      )
    }
    if (dialog.type === 'delete') {
      const activity = activities.find((item) => item.id === dialog.id)
      const title = activity ? localiseActivity(activity, locale).title.trim() || t('editor.untitled') : t('editor.untitled')
      return (
        <Dialog title={t('dialog.deleteTitle')} onCancel={() => setDialog(null)}>
          <p>{t('dialog.deleteBody', { title })}</p>
          <div className="dialog-actions">
            <button type="button" className="btn btn-secondary" onClick={() => setDialog(null)} data-autofocus>
              {t('common.cancel')}
            </button>
            <button type="button" className="btn btn-danger" onClick={() => applyDelete(dialog.id)}>
              {t('dialog.deleteConfirm')}
            </button>
          </div>
        </Dialog>
      )
    }
    if (dialog.type === 'clear') {
      return (
        <Dialog title={t('dialog.clearTitle')} onCancel={() => setDialog(null)}>
          <p>{t('dialog.clearBody')}</p>
          <div className="dialog-actions">
            <button type="button" className="btn btn-secondary" onClick={() => setDialog(null)} data-autofocus>
              {t('common.cancel')}
            </button>
            <button
              type="button"
              className="btn btn-danger"
              onClick={() => {
                void (async () => {
                  try {
                    await repoRef.current.clear()
                  } catch (error) {
                    handleRepoFailure(error)
                  }
                  orphanKeysRef.current.clear()
                  commitActivities([])
                  updateProgress(() => ({}))
                  setSelectedId(null)
                  setDialog(null)
                  showNotice(t('status.cleared'), 'info')
                })()
              }}
            >
              {t('dialog.clearConfirm')}
            </button>
          </div>
        </Dialog>
      )
    }
    if (dialog.type === 'reset') {
      return (
        <Dialog title={t('dialog.resetTitle')} onCancel={() => setDialog(null)}>
          <p>{t('dialog.resetBody', { count: dialog.count })}</p>
          <div className="dialog-actions">
            <button type="button" className="btn btn-secondary" onClick={() => setDialog(null)} data-autofocus>
              {t('common.cancel')}
            </button>
            <button type="button" className="btn btn-primary" onClick={() => applyReset(dialog.id)}>
              {t('dialog.resetConfirm')}
            </button>
          </div>
        </Dialog>
      )
    }
    return (
      <Dialog title={t('dialog.importTitle')} onCancel={() => setDialog(null)}>
        <p>{t('dialog.importBody', { name: dialog.name, count: dialog.count })}</p>
        {!importFits && (
          <p className="dialog-warning" role="alert">
            {t('dialog.importOverflow', { max: MAX_ACTIVITIES, count: dialog.count })}
          </p>
        )}
        <div className="dialog-actions dialog-actions-wrap">
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => setDialog(null)}
            data-autofocus={!importFits ? '' : undefined}
          >
            {t('common.cancel')}
          </button>
          <button
            type="button"
            className="btn btn-primary"
            disabled={!importFits}
            data-autofocus={importFits ? '' : undefined}
            onClick={() => void applyImport('add', dialog.deck, dialog.name)}
          >
            {t('dialog.importAdd')}
          </button>
          <button
            type="button"
            className="btn btn-danger"
            onClick={() => void applyImport('replace', dialog.deck, dialog.name)}
          >
            {t('dialog.importReplace')}
          </button>
        </div>
      </Dialog>
    )
  }

  return (
    <>
      {showStage && stageActivity && stageReveal ? (
        <Stage
          activities={activities}
          activity={stageActivity}
          reveal={stageReveal}
          repo={repo}
          t={t}
          resetSignal={resetSignal}
          onRevealTile={handleRevealTile}
          onRevealNext={handleRevealNext}
          onRevealAll={handleRevealAll}
          onUndo={handleUndo}
          onReshuffle={reshuffle}
          onRequestReset={requestReset}
          onNavigate={handleNavigate}
          onExit={() => setScreen('editor')}
          onOpenHelp={() => setHelpOpen(true)}
        />
      ) : (
        <div className="app-shell">
          <header className="app-header">
            <button
              type="button"
              className="brand-button"
              onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
              aria-label={t('nav.home')}
            >
              <Wordmark t={t} compact />
            </button>
            <div className="header-actions">
              {hydrated && (
                <span className={`save-pill save-${saveState}`} role="status" data-testid="save-status">
                  {saveState === 'saved' && <Icon name="check" size={15} />}
                  {saveState === 'saving' && <span className="spinner" aria-hidden="true" />}
                  {saveState === 'memory' && <span className="status-dot" aria-hidden="true" />}
                  {saveState === 'error' && <span className="status-dot status-dot-error" aria-hidden="true" />}
                  <span>
                    {saveState === 'saved'
                      ? t('editor.saveSaved')
                      : saveState === 'saving'
                        ? t('editor.saveSaving')
                        : saveState === 'memory'
                          ? t('editor.saveMemory')
                          : t('editor.storageErrorTitle')}
                  </span>
                </span>
              )}
              <button
                type="button"
                className="chip-btn"
                onClick={() => setLocale((current) => (current === 'en-GB' ? 'zh-Hans' : 'en-GB'))}
                aria-label={t('nav.language')}
                title={t('nav.language')}
                data-testid="language-toggle"
              >
                <Icon name="globe" size={18} />
                <span>{locale === 'en-GB' ? '中文' : 'English'}</span>
              </button>
              <button
                type="button"
                className="icon-btn header-icon"
                onClick={() => setTheme((current) => (current === 'dark' ? 'light' : 'dark'))}
                aria-label={theme === 'dark' ? t('nav.themeLight') : t('nav.themeDark')}
                title={theme === 'dark' ? t('nav.themeLight') : t('nav.themeDark')}
                data-testid="theme-toggle"
              >
                <Icon name={theme === 'dark' ? 'sun' : 'moon'} size={19} />
              </button>
              <button
                type="button"
                className="chip-btn header-help"
                onClick={() => setHelpOpen(true)}
                aria-label={t('nav.help')}
                title={t('nav.help')}
              >
                <Icon name="help" size={18} />
                <span>{t('help.close') === 'Got it' ? 'Help' : '帮助'}</span>
              </button>
              <button
                type="button"
                className="chip-btn header-about"
                onClick={() => setAboutOpen(true)}
                aria-label={t('nav.about')}
                title={t('nav.about')}
                data-testid="about-button"
              >
                <Icon name="download" size={18} />
                <span>{t('about.getTitle')}</span>
              </button>
            </div>
          </header>

          {hydrated ? (
            <Editor
              t={t}
              locale={locale}
              activities={activities}
              selected={selectedActivity}
              repo={repo}
              saveState={saveState}
              busy={busy}
              onSelect={setSelectedId}
              onAddFiles={addFiles}
              onPasteUnavailable={handlePasteUnavailable}
              onUpdate={updateActivity}
              onGridChange={requestGridChange}
              onReshuffle={reshuffle}
              onMove={moveActivity}
              onDuplicate={(id) => void duplicate(id)}
              onRequestDelete={(id) => setDialog({ type: 'delete', id })}
              onPresent={startPresentation}
              onPlaySample={() => seedSamples(true)}
              onOpenSamples={() => seedSamples(false)}
              onExport={() => void exportBackup()}
              onImportFile={handleImportFile}
              onRequestClear={() => setDialog({ type: 'clear' })}
              onRetrySave={() => void retrySave()}
            />
          ) : (
            <main className="boot-screen" aria-busy="true" data-testid="boot-screen">
              <LogoMark size={64} />
              <p>{t('stage.loading')}</p>
            </main>
          )}
        </div>
      )}

      {helpOpen && <HelpDialog t={t} onClose={() => setHelpOpen(false)} />}
      {aboutOpen && <AboutDialog t={t} onClose={() => setAboutOpen(false)} />}
      {renderDialog()}

      {notice && (
        <div className={`notice notice-${notice.tone}`} role={notice.tone === 'error' ? 'alert' : 'status'} data-testid="notice">
          <div className="notice-text">
            {notice.messages.map((message, index) => (
              <p key={`${index}-${message}`}>{message}</p>
            ))}
          </div>
          <button type="button" className="notice-close" onClick={() => setNotice(null)} aria-label={t('common.dismiss')}>
            <Icon name="close" size={18} />
          </button>
        </div>
      )}

      {waitingUpdate && !showStage && (
        <div className="update-banner" role="status" data-testid="update-banner">
          <span>{t('sw.ready')}</span>
          <button type="button" className="btn btn-small btn-primary" onClick={waitingUpdate.apply}>
            {t('sw.refresh')}
          </button>
          <button
            type="button"
            className="notice-close"
            onClick={() => setWaitingUpdate(null)}
            aria-label={t('common.dismiss')}
          >
            <Icon name="close" size={16} />
          </button>
        </div>
      )}
    </>
  )
}
