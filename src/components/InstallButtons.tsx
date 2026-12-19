import { useEffect, useId, useState } from 'react'
import type { Translate } from '../lib/i18n'
import { detectPlatform, pickMacArchitecture, type MacArchitecture, type Platform } from '../lib/platform'
import { isDesktopRuntime } from '../lib/pwa'
import { APP_RELEASES, DOWNLOADS_READY, DOWNLOAD_ASSETS } from '../lib/version'
import { Icon } from './Icon'

interface UserAgentData {
  platform?: string
  getHighEntropyValues?: (hints: string[]) => Promise<{ architecture?: string }>
}

const readUserAgentData = (): UserAgentData | undefined =>
  (navigator as Navigator & { userAgentData?: UserAgentData }).userAgentData

/**
 * One-click installer buttons for the front page. Each button is a plain link
 * straight to the installer in the latest GitHub release, so it works without
 * JavaScript navigation, tracking or a redirect through this site.
 */
export function InstallButtons({ t }: { t: Translate }) {
  const headingId = useId()
  const [platform, setPlatform] = useState<Platform>('other')
  const [macArch, setMacArch] = useState<MacArchitecture>('arm')

  useEffect(() => {
    if (isDesktopRuntime()) return
    const data = readUserAgentData()
    const detected = detectPlatform(
      data?.platform ?? navigator.platform ?? '',
      navigator.userAgent,
      navigator.maxTouchPoints ?? 0,
    )
    setPlatform(detected)
    // CPU architecture is only relevant for choosing between the two Mac DMGs.
    if (detected !== 'mac' || typeof data?.getHighEntropyValues !== 'function') return
    data
      .getHighEntropyValues(['architecture'])
      .then((values) => setMacArch(pickMacArchitecture(values.architecture)))
      .catch(() => undefined)
  }, [])

  // Inside the desktop app the installers are already installed.
  if (isDesktopRuntime()) return null

  const macIsIntel = macArch === 'intel'
  const macHref = macIsIntel ? DOWNLOAD_ASSETS.macIntel : DOWNLOAD_ASSETS.macArm
  const macMeta = macIsIntel ? t('install.macIntelMeta') : t('install.macArmMeta')
  const macAltHref = macIsIntel ? DOWNLOAD_ASSETS.macArm : DOWNLOAD_ASSETS.macIntel
  const macAltLabel = macIsIntel ? t('install.macArmAlt') : t('install.macIntelAlt')

  return (
    <section className="install-panel" data-testid="install-panel" aria-labelledby={headingId}>
      <div className="install-head">
        <h2 id={headingId}>{t('install.title')}</h2>
        <p>{t('install.body')}</p>
      </div>

      {!DOWNLOADS_READY && (
        <p className="pending-note" role="note" data-testid="downloads-pending">
          <strong>{t('about.pendingTitle')}</strong> {t('about.pendingBody')}
        </p>
      )}

      <ul className="install-grid">
        <li className="install-item">
          <a
            className={`install-btn${platform === 'windows' ? ' is-recommended' : ''}`}
            data-testid="install-windows"
            href={DOWNLOAD_ASSETS.windows}
            target="_blank"
            rel="noopener noreferrer"
          >
            <span className="install-icon"><Icon name="windows" size={22} /></span>
            <span className="install-text">
              {platform === 'windows' && <span className="install-badge">{t('install.recommended')}</span>}
              <span className="install-os">Windows</span>
              <span className="install-meta">{t('install.windowsMeta')}</span>
            </span>
            <span className="install-arrow"><Icon name="download" size={18} /></span>
          </a>
        </li>

        <li className="install-item">
          <a
            className={`install-btn${platform === 'mac' ? ' is-recommended' : ''}`}
            data-testid="install-mac"
            href={macHref}
            target="_blank"
            rel="noopener noreferrer"
          >
            <span className="install-icon"><Icon name="apple" size={22} /></span>
            <span className="install-text">
              {platform === 'mac' && <span className="install-badge">{t('install.recommended')}</span>}
              <span className="install-os">macOS</span>
              <span className="install-meta">{macMeta}</span>
            </span>
            <span className="install-arrow"><Icon name="download" size={18} /></span>
          </a>
          <a className="install-alt" data-testid="install-mac-alt" href={macAltHref} target="_blank" rel="noopener noreferrer">
            {macAltLabel}
          </a>
        </li>

        <li className="install-item">
          <a
            className={`install-btn${platform === 'linux' ? ' is-recommended' : ''}`}
            data-testid="install-linux"
            href={DOWNLOAD_ASSETS.linuxAppImage}
            target="_blank"
            rel="noopener noreferrer"
          >
            <span className="install-icon"><Icon name="terminal" size={22} /></span>
            <span className="install-text">
              {platform === 'linux' && <span className="install-badge">{t('install.recommended')}</span>}
              <span className="install-os">Linux</span>
              <span className="install-meta">{t('install.linuxMeta')}</span>
            </span>
            <span className="install-arrow"><Icon name="download" size={18} /></span>
          </a>
          <a className="install-alt" data-testid="install-linux-alt" href={DOWNLOAD_ASSETS.linuxDeb} target="_blank" rel="noopener noreferrer">
            {t('install.linuxDebAlt')}
          </a>
        </li>
      </ul>

      <p className="install-foot">
        <span>{t('install.signing')}</span>
        <a href={APP_RELEASES} target="_blank" rel="noopener noreferrer">{t('install.allDownloads')}</a>
      </p>
    </section>
  )
}
