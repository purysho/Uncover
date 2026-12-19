import { useEffect, useId, useRef, useState, type ChangeEvent, type DragEvent } from 'react'
import { gridSummaryKey, modeLabelKey } from '../lib/activity'
import type { Locale, Translate } from '../lib/i18n'
import { localiseActivity } from '../lib/i18n'
import { sampleUrl } from '../lib/samples'
import type { DeckRepository } from '../lib/storage'
import { GRID_SIZES, MAX_ACTIVITIES, REVEAL_MODES, type Activity, type GridSize, type RevealMode } from '../lib/types'
import { Icon } from './Icon'
import { InstallButtons } from './InstallButtons'
import { ImageFrame } from './Media'

export type SaveState = 'saved' | 'saving' | 'memory' | 'error'

interface EditorProps {
  t: Translate
  locale: Locale
  activities: Activity[]
  selected: Activity | null
  repo: DeckRepository
  saveState: SaveState
  busy: boolean
  onSelect: (id: string) => void
  onAddFiles: (files: File[]) => void | Promise<void>
  onPasteUnavailable: () => void
  onUpdate: (activity: Activity) => void
  onGridChange: (id: string, grid: GridSize) => void
  onReshuffle: (id: string) => void
  onMove: (id: string, delta: -1 | 1) => void
  onDuplicate: (id: string) => void
  onRequestDelete: (id: string) => void
  onPresent: (id: string) => void
  onPlaySample: () => void
  onOpenSamples: () => void
  onExport: () => void
  onImportFile: (file: File) => void | Promise<void>
  onRequestClear: () => void
  onRetrySave: () => void
}

type TextField = 'title' | 'question' | 'hint' | 'answer' | 'description'

const HERO_COVERED = new Set([0, 1, 2, 3, 5, 7])

/**
 * Real screenshots of the app (captured from the production build by
 * `npm run capture:screenshots`), resolved against document.baseURI so they
 * work at /Uncover/, at the preview root and inside the desktop shell.
 */
const SHOWCASE_SHOTS = [
  { file: 'stage.jpg', alt: 'shots.stageAlt', caption: 'shots.stageCaption', width: 1280, height: 820, phone: false },
  { file: 'editor.jpg', alt: 'shots.editorAlt', caption: 'shots.editorCaption', width: 1280, height: 820, phone: false },
  { file: 'phone.jpg', alt: 'shots.phoneAlt', caption: 'shots.phoneCaption', width: 780, height: 1688, phone: true },
] as const

function Choice({
  name,
  value,
  checked,
  onChange,
  label,
  hint,
}: {
  name: string
  value: string
  checked: boolean
  onChange: () => void
  label: string
  hint?: string
}) {
  return (
    <label className="choice">
      <input type="radio" name={name} value={value} checked={checked} onChange={onChange} />
      <span className="choice-body">
        <span className="choice-label">{label}</span>
        {hint && <span className="choice-hint">{hint}</span>}
      </span>
    </label>
  )
}

export function Editor(props: EditorProps) {
  const {
    t,
    locale,
    activities,
    selected,
    repo,
    saveState,
    busy,
    onSelect,
    onAddFiles,
    onPasteUnavailable,
    onUpdate,
    onGridChange,
    onReshuffle,
    onMove,
    onDuplicate,
    onRequestDelete,
    onPresent,
    onPlaySample,
    onOpenSamples,
    onExport,
    onImportFile,
    onRequestClear,
    onRetrySave,
  } = props

  const ids = useId()
  const fileInputRef = useRef<HTMLInputElement>(null)
  const importInputRef = useRef<HTMLInputElement>(null)
  const dragDepth = useRef(0)
  const [dragging, setDragging] = useState(false)

  const pickImages = () => fileInputRef.current?.click()
  const pickBackup = () => importInputRef.current?.click()

  useEffect(() => {
    const handlePaste = (event: ClipboardEvent) => {
      const data = event.clipboardData
      if (!data) return
      const item = Array.from(data.items).find((entry) => entry.kind === 'file' && entry.type.startsWith('image/'))
      if (!item) return
      const file = item.getAsFile()
      event.preventDefault()
      if (file) void onAddFiles([file])
      else onPasteUnavailable()
    }
    window.addEventListener('paste', handlePaste)
    return () => window.removeEventListener('paste', handlePaste)
  }, [onAddFiles, onPasteUnavailable])

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.currentTarget.files ?? [])
    event.currentTarget.value = ''
    if (files.length > 0) void onAddFiles(files)
  }

  const handleImportChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.currentTarget.files?.[0]
    event.currentTarget.value = ''
    if (file) void onImportFile(file)
  }

  const hasFiles = (event: DragEvent) => Array.from(event.dataTransfer.types).includes('Files')
  const handleDragEnter = (event: DragEvent) => {
    if (!hasFiles(event)) return
    event.preventDefault()
    dragDepth.current += 1
    setDragging(true)
  }
  const handleDragOver = (event: DragEvent) => {
    if (!hasFiles(event)) return
    event.preventDefault()
    event.dataTransfer.dropEffect = 'copy'
  }
  const handleDragLeave = (event: DragEvent) => {
    if (!hasFiles(event)) return
    dragDepth.current = Math.max(0, dragDepth.current - 1)
    if (dragDepth.current === 0) setDragging(false)
  }
  const handleDrop = (event: DragEvent) => {
    if (!hasFiles(event)) return
    event.preventDefault()
    dragDepth.current = 0
    setDragging(false)
    const files = Array.from(event.dataTransfer.files)
    if (files.length > 0) void onAddFiles(files)
  }

  const display = selected ? localiseActivity(selected, locale) : null

  const setText = (field: TextField, value: string) => {
    if (!display) return
    // Editing a built-in sample's text opts out of automatic localisation.
    onUpdate({ ...display, [field]: value, localiseSample: false })
  }

  const setGrid = (grid: GridSize) => {
    if (!display) return
    if (display.grid === grid) return
    onGridChange(display.id, grid)
  }

  const setMode = (mode: RevealMode) => {
    if (!display || display.mode === mode) return
    onUpdate({ ...display, mode })
  }

  const setFit = (fit: 'contain' | 'cover') => {
    if (!display || display.fit === fit) return
    onUpdate({ ...display, fit })
  }

  return (
    <div
      className="editor"
      data-testid="editor"
      onDragEnter={handleDragEnter}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      <input
        ref={fileInputRef}
        type="file"
        className="visually-hidden-input"
        accept="image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp"
        multiple
        tabIndex={-1}
        aria-hidden="true"
        data-testid="file-input"
        onChange={handleFileChange}
      />
      <input
        ref={importInputRef}
        type="file"
        className="visually-hidden-input"
        accept="application/json,.json"
        tabIndex={-1}
        aria-hidden="true"
        data-testid="import-input"
        onChange={handleImportChange}
      />

      {activities.length === 0 || !display ? (
        <div className="empty-state">
          <section className="hero-copy">
            <p className="hero-kicker">{t('brand.tagline')}</p>
            <h1>{t('editor.emptyTitle')}</h1>
            <p className="hero-lede">{t('editor.emptyBody')}</p>
            <div className="hero-actions">
              <button type="button" className="btn btn-primary btn-large" onClick={pickImages} disabled={busy}>
                <Icon name="image" size={20} />
                {t('editor.addFile')}
              </button>
              <button type="button" className="btn btn-amber btn-large" onClick={onPlaySample} disabled={busy} data-testid="play-sample">
                <Icon name="play" size={20} />
                {t('editor.playSample')}
              </button>
            </div>
            <button type="button" className="text-link" onClick={onOpenSamples} data-testid="open-samples">
              {t('editor.openSamples')}
              <Icon name="next" size={16} />
            </button>
            <p className="hero-hint">{t('editor.addHint')}</p>
            <p className="hero-paste">{t('editor.pasted')}</p>
          </section>

          <section className="hero-art" aria-hidden="true">
            <p className="hero-art-label">{t('editor.sampleTitle')}</p>
            <div className="hero-picture">
              <img src={sampleUrl('bicycle', document.baseURI)} alt="" draggable={false} />
              <div className="hero-tiles">
                {Array.from({ length: 9 }, (_, index) => (
                  <span key={index} className={HERO_COVERED.has(index) ? 'hero-tile is-covered' : 'hero-tile is-open'} />
                ))}
              </div>
            </div>
            <p className="hero-art-caption">{t('sample.bicycle.hint')}</p>
          </section>

          <InstallButtons t={t} />

          <section className="shots" aria-labelledby={`${ids}-shots`} data-testid="screenshots">
            <div className="shots-head">
              <p className="hero-kicker">{t('shots.kicker')}</p>
              <h2 id={`${ids}-shots`}>{t('shots.title')}</h2>
              <p>{t('shots.body')}</p>
            </div>
            <div className="shots-grid">
              {SHOWCASE_SHOTS.map((shot, index) => (
                <figure key={shot.file} className={`shot ${shot.phone ? 'shot-phone' : 'shot-wide'}`}>
                  <img
                    src={new URL(`screenshots/${shot.file}`, document.baseURI).href}
                    alt={t(shot.alt)}
                    width={shot.width}
                    height={shot.height}
                    loading={index === 0 ? 'eager' : 'lazy'}
                    decoding="async"
                  />
                  <figcaption>{t(shot.caption)}</figcaption>
                </figure>
              ))}
            </div>
          </section>

          <section className="empty-privacy">
            <span className="privacy-mark"><Icon name="check" size={18} /></span>
            <p>{t('about.privacy')}</p>
          </section>
        </div>
      ) : (
        <div className="workspace">
          <aside className="deck-panel" aria-label={t('editor.deck')}>
            <div className="deck-heading">
              <h2>{t('editor.deck')}</h2>
              <span className="count-pill" data-testid="deck-count">
                {t('editor.deckCount', { count: activities.length, max: MAX_ACTIVITIES })}
              </span>
            </div>

            <ol className="deck-list" data-testid="deck-list">
              {activities.map((activity, index) => {
                const item = localiseActivity(activity, locale)
                const isSelected = activity.id === selected?.id
                const title = item.title.trim() || t('editor.untitled')
                return (
                  <li key={activity.id} className={`deck-item${isSelected ? ' is-selected' : ''}`} data-testid={`deck-item-${index}`}>
                    <button
                      type="button"
                      className="deck-select"
                      aria-current={isSelected ? 'true' : undefined}
                      onClick={() => onSelect(activity.id)}
                    >
                      <span className="deck-thumb">
                        <ImageFrame image={item.image} repo={repo} alt="" fit="contain" t={t} />
                      </span>
                      <span className="deck-item-text">
                        <span className="deck-item-title">{title}</span>
                        <span className="deck-item-meta">
                          {t('editor.summary', {
                            grid: t(gridSummaryKey(item.grid)),
                            mode: t(modeLabelKey(item.mode)),
                          })}
                        </span>
                      </span>
                    </button>
                    <div className="deck-item-actions">
                      <button
                        type="button"
                        className="icon-btn"
                        aria-label={t('editor.moveEarlier', { title })}
                        title={t('editor.moveEarlier', { title })}
                        disabled={index === 0}
                        onClick={() => onMove(activity.id, -1)}
                      >
                        <Icon name="up" size={17} />
                      </button>
                      <button
                        type="button"
                        className="icon-btn"
                        aria-label={t('editor.moveLater', { title })}
                        title={t('editor.moveLater', { title })}
                        disabled={index === activities.length - 1}
                        onClick={() => onMove(activity.id, 1)}
                      >
                        <Icon name="down" size={17} />
                      </button>
                      <button
                        type="button"
                        className="icon-btn"
                        aria-label={t('editor.duplicate', { title })}
                        title={t('editor.duplicate', { title })}
                        disabled={activities.length >= MAX_ACTIVITIES}
                        onClick={() => onDuplicate(activity.id)}
                      >
                        <Icon name="copy" size={16} />
                      </button>
                      <button
                        type="button"
                        className="icon-btn icon-btn-danger"
                        aria-label={t('editor.delete', { title })}
                        title={t('editor.delete', { title })}
                        onClick={() => onRequestDelete(activity.id)}
                      >
                        <Icon name="trash" size={16} />
                      </button>
                    </div>
                  </li>
                )
              })}
            </ol>

            <button
              type="button"
              className="btn btn-secondary deck-add"
              onClick={pickImages}
              disabled={busy || activities.length >= MAX_ACTIVITIES}
            >
              <Icon name="plus" size={18} />
              {t('editor.addImage')}
            </button>
            <p className="deck-hint">{t('editor.addHint')}</p>

            <section className="data-card" aria-labelledby={`${ids}-data`}>
              <h3 id={`${ids}-data`}>{t('data.title')}</h3>
              <div className="data-actions">
                <button type="button" className="btn btn-quiet btn-small" onClick={onExport} data-testid="export-button">
                  <Icon name="download" size={17} />
                  {t('data.export')}
                </button>
                <button type="button" className="btn btn-quiet btn-small" onClick={pickBackup} data-testid="import-button">
                  <Icon name="upload" size={17} />
                  {t('data.import')}
                </button>
              </div>
              <button type="button" className="text-link text-link-danger" onClick={onRequestClear}>
                {t('data.clear')}
              </button>
              <p>{t('data.note')}</p>
            </section>
          </aside>

          <section className="workbench" aria-label={t('editor.pictureSettings')}>
            {saveState === 'memory' && (
              <div className="status-banner status-memory" role="alert" data-testid="memory-banner">
                <strong>{t('editor.saveMemory')}</strong>
                <p>{t('editor.saveMemoryDetail')}</p>
                <button type="button" className="btn btn-small btn-secondary" onClick={onExport}>
                  <Icon name="download" size={16} />
                  {t('data.export')}
                </button>
              </div>
            )}
            {saveState === 'error' && (
              <div className="status-banner status-error" role="alert" data-testid="error-banner">
                <strong>{t('editor.storageErrorTitle')}</strong>
                <p>{t('editor.storageErrorDetail')}</p>
                <div className="banner-actions">
                  <button type="button" className="btn btn-small btn-secondary" onClick={onRetrySave}>
                    {t('editor.retrySave')}
                  </button>
                  <button type="button" className="btn btn-small btn-quiet" onClick={onExport}>
                    {t('data.export')}
                  </button>
                </div>
              </div>
            )}

            <div className="preview-column">
              <div className="preview-heading">
                <div>
                  <p className="eyebrow">{t('editor.previewLabel')}</p>
                  <h2>{display.title.trim() || t('editor.untitled')}</h2>
                </div>
                <button
                  type="button"
                  className="btn btn-primary btn-present"
                  onClick={() => onPresent(display.id)}
                  data-testid="present-button"
                  title={t('editor.presentHint')}
                >
                  <Icon name="play" size={20} />
                  {t('editor.present')}
                </button>
              </div>
              <div className="preview-stage">
                <ImageFrame
                  image={display.image}
                  repo={repo}
                  alt={t('editor.previewLabel')}
                  fit={display.fit}
                  t={t}
                  overlayGrid={display.grid}
                  className="editor-frame"
                />
              </div>
              <div className="preview-meta">
                <span><Icon name="image" size={16} />{t('editor.imageInfo', { width: display.image.width, height: display.image.height })}</span>
                <span><Icon name="grid" size={16} />{t('editor.summary', { grid: t(gridSummaryKey(display.grid)), mode: t(modeLabelKey(display.mode)) })}</span>
              </div>
            </div>

            <form className="settings-form" onSubmit={(event) => event.preventDefault()}>
              <section className="form-section">
                <h2>{t('editor.pictureSettings')}</h2>
                {display.localiseSample && (
                  <p className="sample-note">{t('editor.sampleLocalised')}</p>
                )}
                <div className="field">
                  <label htmlFor={`${ids}-title`}>{t('editor.title')}</label>
                  <input
                    id={`${ids}-title`}
                    type="text"
                    value={display.title}
                    maxLength={120}
                    placeholder={t('editor.titlePlaceholder')}
                    onChange={(event) => setText('title', event.currentTarget.value)}
                  />
                </div>
                <div className="field">
                  <label htmlFor={`${ids}-question`}>{t('editor.question')}</label>
                  <textarea
                    id={`${ids}-question`}
                    value={display.question}
                    rows={2}
                    maxLength={500}
                    placeholder={t('editor.questionPlaceholder')}
                    onChange={(event) => setText('question', event.currentTarget.value)}
                  />
                </div>
                <div className="field-row">
                  <div className="field">
                    <label htmlFor={`${ids}-hint`}>{t('editor.hint')}</label>
                    <textarea
                      id={`${ids}-hint`}
                      value={display.hint}
                      rows={2}
                      maxLength={300}
                      placeholder={t('editor.hintPlaceholder')}
                      onChange={(event) => setText('hint', event.currentTarget.value)}
                    />
                  </div>
                  <div className="field">
                    <label htmlFor={`${ids}-answer`}>{t('editor.answer')}</label>
                    <textarea
                      id={`${ids}-answer`}
                      value={display.answer}
                      rows={2}
                      maxLength={300}
                      placeholder={t('editor.answerPlaceholder')}
                      onChange={(event) => setText('answer', event.currentTarget.value)}
                    />
                  </div>
                </div>
                <div className="field">
                  <label htmlFor={`${ids}-description`}>{t('editor.description')}</label>
                  <textarea
                    id={`${ids}-description`}
                    value={display.description}
                    rows={3}
                    maxLength={1200}
                    placeholder={t('editor.descriptionPlaceholder')}
                    aria-describedby={`${ids}-description-note`}
                    onChange={(event) => setText('description', event.currentTarget.value)}
                  />
                  <p id={`${ids}-description-note`} className="field-note">{t('editor.descriptionNote')}</p>
                </div>
              </section>

              <section className="form-section">
                <h2>{t('editor.revealSetup')}</h2>

                <fieldset className="field">
                  <legend>{t('editor.grid')}</legend>
                  <div className="choice-row choice-grid" data-testid="grid-choices">
                    {GRID_SIZES.map((grid) => (
                      <Choice
                        key={grid}
                        name={`${ids}-grid`}
                        value={String(grid)}
                        checked={display.grid === grid}
                        onChange={() => setGrid(grid)}
                        label={t('editor.gridLabel', { n: grid })}
                      />
                    ))}
                  </div>
                </fieldset>

                <fieldset className="field">
                  <legend>{t('editor.mode')}</legend>
                  <div className="choice-row choice-mode">
                    {REVEAL_MODES.map((mode) => (
                      <Choice
                        key={mode}
                        name={`${ids}-mode`}
                        value={mode}
                        checked={display.mode === mode}
                        onChange={() => setMode(mode)}
                        label={t(modeLabelKey(mode))}
                      />
                    ))}
                  </div>
                  <p className="field-note">
                    {display.mode === 'manual'
                      ? t('editor.modeManualHelp')
                      : display.mode === 'random'
                        ? t('editor.modeRandomHelp')
                        : t('editor.modeTimedHelp')}
                  </p>
                </fieldset>

                {display.mode === 'timed' && (
                  <div className="field interval-field">
                    <label htmlFor={`${ids}-interval`}>{t('editor.interval')}</label>
                    <div className="range-row">
                      <input
                        id={`${ids}-interval`}
                        type="range"
                        min={3}
                        max={30}
                        step={1}
                        value={display.intervalSeconds}
                        aria-valuetext={t('editor.intervalValue', { n: display.intervalSeconds })}
                        onChange={(event) => onUpdate({ ...display, intervalSeconds: Number(event.currentTarget.value) })}
                      />
                      <output htmlFor={`${ids}-interval`}>{t('editor.intervalValue', { n: display.intervalSeconds })}</output>
                    </div>
                  </div>
                )}

                <fieldset className="field">
                  <legend>{t('editor.fit')}</legend>
                  <div className="choice-row choice-fit">
                    <Choice
                      name={`${ids}-fit`}
                      value="contain"
                      checked={display.fit === 'contain'}
                      onChange={() => setFit('contain')}
                      label={t('editor.fitContain')}
                    />
                    <Choice
                      name={`${ids}-fit`}
                      value="cover"
                      checked={display.fit === 'cover'}
                      onChange={() => setFit('cover')}
                      label={t('editor.fitCover')}
                    />
                  </div>
                  <p className="field-note" role="status">
                    {display.fit === 'contain' ? t('editor.fitContainHelp') : t('editor.fitCoverHelp')}
                  </p>
                </fieldset>

                <div className="field seed-field">
                  <span className="field-label">{t('editor.seed')}</span>
                  <div className="seed-row">
                    <output className="seed-value" data-testid="seed-value" aria-label={t('editor.seed')}>{display.seed}</output>
                    <button
                      type="button"
                      className="btn btn-small btn-secondary"
                      onClick={() => onReshuffle(display.id)}
                    >
                      <Icon name="shuffle" size={16} />
                      {t('editor.reshuffle')}
                    </button>
                  </div>
                  <p className="field-note">{t('editor.reshuffleHelp')}</p>
                </div>
              </section>

              {saveState === 'saving' && (
                <p className="saving-note" role="status">{t('editor.savingDetail')}</p>
              )}
            </form>
          </section>
        </div>
      )}

      {/* Kept below the workspace too, so the one-click installers stay on the main page with a deck open. */}
      {activities.length > 0 && display && (
        <div className="workspace-install">
          <InstallButtons t={t} />
        </div>
      )}

      {dragging && (
        <div className="drop-overlay" aria-hidden="true">
          <div className="drop-card">
            <Icon name="image" size={36} />
            <strong>{t('editor.dropHere')}</strong>
          </div>
        </div>
      )}
    </div>
  )
}
