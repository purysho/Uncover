/** Which desktop installer matches the visitor's device. */
export type Platform = 'windows' | 'mac' | 'linux' | 'other'

export type MacArchitecture = 'arm' | 'intel'

/**
 * Best-effort platform detection from the browser's platform hint and user
 * agent string. Tablets and phones (including iPads, which claim to be Macs)
 * are reported as "other" because desktop installers do not apply to them.
 */
export function detectPlatform(
  platformHint: string,
  userAgent: string,
  maxTouchPoints = 0,
): Platform {
  const platform = platformHint.toLowerCase()
  const ua = userAgent.toLowerCase()
  if (/android|iphone|ipad|ipod/.test(ua)) return 'other'
  if (platform.includes('win') || ua.includes('windows')) return 'windows'
  if (platform.includes('mac') || ua.includes('macintosh') || ua.includes('mac os x')) {
    // iPadOS 13+ sends a desktop Mac user agent; a touch screen gives it away.
    return maxTouchPoints > 1 ? 'other' : 'mac'
  }
  if (platform.includes('linux') || ua.includes('linux') || ua.includes('x11')) return 'linux'
  return 'other'
}

/**
 * Picks the macOS installer for the reported CPU architecture. Chromium
 * exposes "arm" or "x86" through user-agent client hints; anything else
 * (including browsers without the hint) defaults to Apple Silicon, which is
 * what most Macs sold since 2020 use.
 */
export function pickMacArchitecture(architecture: string | undefined): MacArchitecture {
  return architecture?.toLowerCase() === 'x86' ? 'intel' : 'arm'
}
