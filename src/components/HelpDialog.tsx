import type { Translate } from '../lib/i18n'
import { Dialog } from './Dialog'
import { Icon } from './Icon'

const SHORTCUTS = [
  ['Space', 'stage.shortcutSpace'],
  ['↑ ↓ ← →', 'stage.shortcutArrows'],
  ['N / P', 'stage.shortcutNP'],
  ['U', 'stage.shortcutU'],
  ['R', 'stage.shortcutR'],
  ['H', 'stage.shortcutH'],
  ['A', 'stage.shortcutA'],
  ['F', 'stage.shortcutF'],
  ['Esc', 'stage.shortcutEsc'],
] as const

export function HelpDialog({ t, onClose }: { t: Translate; onClose: () => void }) {
  return (
    <Dialog title={t('help.title')} onCancel={onClose} wide>
      <p className="dialog-lede">{t('help.intro')}</p>
      <div className="help-steps">
        <section>
          <span className="step-number" aria-hidden="true">1</span>
          <h3>{t('help.step1Title')}</h3>
          <p>{t('help.step1Body')}</p>
        </section>
        <section>
          <span className="step-number" aria-hidden="true">2</span>
          <h3>{t('help.step2Title')}</h3>
          <p>{t('help.step2Body')}</p>
        </section>
        <section>
          <span className="step-number" aria-hidden="true">3</span>
          <h3>{t('help.step3Title')}</h3>
          <p>{t('help.step3Body')}</p>
        </section>
      </div>

      <div className="help-grid">
        <section className="help-card help-card-teal">
          <h3>{t('help.tipsTitle')}</h3>
          <p>{t('help.tipsBody')}</p>
        </section>
        <section className="help-card help-card-amber">
          <h3>{t('help.accessTitle')}</h3>
          <p>{t('help.accessBody')}</p>
        </section>
        <section className="help-card">
          <h3>{t('help.privacyTitle')}</h3>
          <p>{t('help.privacyBody')}</p>
        </section>
      </div>

      <section className="shortcut-section" aria-labelledby="shortcuts-heading">
        <h3 id="shortcuts-heading">{t('help.shortcutsTitle')}</h3>
        <dl className="shortcut-list">
          {SHORTCUTS.map(([keys, descriptionKey]) => (
            <div key={keys}>
              <dt><kbd>{keys}</kbd></dt>
              <dd>{t(descriptionKey)}</dd>
            </div>
          ))}
        </dl>
        <p className="field-note">{t('editor.pasted')}</p>
      </section>

      <div className="dialog-actions">
        <button type="button" className="btn btn-primary" onClick={onClose} data-autofocus>
          <Icon name="check" size={18} />
          {t('help.close')}
        </button>
      </div>
    </Dialog>
  )
}
