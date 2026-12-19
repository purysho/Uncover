import type { Translate } from '../lib/i18n'

/** Brand mark: a 3 × 3 grid with two tiles lifted away to show a warm discovery. */
export function LogoMark({ size = 36, title }: { size?: number; title?: string }) {
  return (
    <svg
      className="logo-mark"
      width={size}
      height={size}
      viewBox="0 0 64 64"
      role={title ? 'img' : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
      focusable="false"
    >
      <rect x="2" y="2" width="60" height="60" rx="17" fill="#15243A" />
      <rect x="11" y="11" width="12" height="12" rx="3.6" fill="#F8F5EC" />
      <rect x="26" y="11" width="12" height="12" rx="3.6" fill="#F4C65D" />
      <rect x="11" y="26" width="12" height="12" rx="3.6" fill="#3C9D91" />
      <rect x="26" y="26" width="12" height="12" rx="3.6" fill="#F8F5EC" />
      <rect x="11" y="41" width="12" height="12" rx="3.6" fill="#F4C65D" />
      <circle cx="44" cy="42" r="13" fill="#F8F5EC" />
      <path d="M37 42c2.4-3.8 5-5.7 7.5-5.7 2.3 0 4.7 1.9 6.5 5.7-1.8 3.9-4.2 5.8-6.5 5.8-2.5 0-5.1-1.9-7.5-5.8Z" fill="#15243A" />
      <circle cx="44.5" cy="42" r="3.4" fill="#F4C65D" />
      <circle cx="45.4" cy="41" r="1.1" fill="#15243A" />
      <path d="M33 16.5 45 6" stroke="#F8F5EC" strokeWidth="3.2" strokeLinecap="round" strokeDasharray="0.1 5.4" />
    </svg>
  )
}

export function Wordmark({ t, compact = false }: { t: Translate; compact?: boolean }) {
  return (
    <span className="wordmark">
      <LogoMark size={compact ? 30 : 36} />
      <span className="wordmark-text">
        <strong>Uncover</strong>
        {!compact && <span>{t('brand.tagline')}</span>}
      </span>
    </span>
  )
}
