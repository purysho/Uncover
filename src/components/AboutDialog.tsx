import type { Translate } from '../lib/i18n'
import {
  APP_CHECKSUMS_URL,
  APP_LIVE_URL,
  APP_RELEASE_NOTES,
  APP_VERSION,
  DOWNLOADS_READY,
  DOWNLOAD_ASSETS,
} from '../lib/version'
import { Dialog } from './Dialog'
import { Icon } from './Icon'
import { LogoMark } from './Logo'

const DOWNLOADS = [
  { key: 'about.windows', url: DOWNLOAD_ASSETS.windows },
  { key: 'about.macArm', url: DOWNLOAD_ASSETS.macArm },
  { key: 'about.macIntel', url: DOWNLOAD_ASSETS.macIntel },
  { key: 'about.linuxAppImage', url: DOWNLOAD_ASSETS.linuxAppImage },
  { key: 'about.linuxDeb', url: DOWNLOAD_ASSETS.linuxDeb },
] as const

export function AboutDialog({ t, onClose }: { t: Translate; onClose: () => void }) {
  return (
    <Dialog title={t('about.title')} onCancel={onClose} wide>
      <div className="about-head">
        <LogoMark size={56} />
        <div>
          <p className="about-version">{t('about.version', { version: APP_VERSION })}</p>
          <p>{t('about.description')}</p>
        </div>
      </div>

      <section className="about-section">
        <h3>{t('about.getTitle')}</h3>
        {!DOWNLOADS_READY && (
          <p className="pending-note" role="note" data-testid="downloads-pending">
            <strong>{t('about.pendingTitle')}</strong> {t('about.pendingBody')}
          </p>
        )}
        <div className="download-grid">
          <a className="btn btn-primary download-link" href={APP_LIVE_URL} target="_blank" rel="noopener noreferrer">
            <Icon name="globe" size={18} />
            {t('about.browser')}
          </a>
          {DOWNLOADS.map((item) => (
            <a key={item.key} className="btn btn-secondary download-link" href={item.url} target="_blank" rel="noopener noreferrer">
              <Icon name="download" size={18} />
              {t(item.key)}
            </a>
          ))}
        </div>
        <div className="about-links">
          <a href={APP_RELEASE_NOTES} target="_blank" rel="noopener noreferrer">{t('about.releaseNotes')}</a>
          <a href={APP_CHECKSUMS_URL} target="_blank" rel="noopener noreferrer">{t('about.checksums')}</a>
        </div>
        <p className="field-note">{t('about.signing')}</p>
        <p className="field-note">{t('about.linuxNote')}</p>
      </section>

      <section className="about-section about-privacy">
        <h3>{t('help.privacyTitle')}</h3>
        <p>{t('about.privacy')}</p>
        <p className="field-note">{t('about.credits')}</p>
      </section>

      <div className="dialog-actions">
        <button type="button" className="btn btn-primary" onClick={onClose} data-autofocus>
          {t('common.close')}
        </button>
      </div>
    </Dialog>
  )
}
