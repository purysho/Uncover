export const APP_VERSION = '1.0.0'
export const APP_REPOSITORY = 'https://github.com/purysho/Uncover'
export const APP_RELEASES = `${APP_REPOSITORY}/releases/latest`
export const APP_RELEASE_NOTES = `${APP_REPOSITORY}/releases/tag/v${APP_VERSION}`
export const APP_LIVE_URL = 'https://purysho.github.io/Uncover/'
export const APP_CHECKSUMS_URL = `${APP_RELEASES}/download/SHA256SUMS.txt`
export const DOWNLOAD_ASSETS = {
  windows: `${APP_RELEASES}/download/Uncover-Windows-x64.exe`,
  macArm: `${APP_RELEASES}/download/Uncover-macOS-arm64.dmg`,
  macIntel: `${APP_RELEASES}/download/Uncover-macOS-x64.dmg`,
  linuxAppImage: `${APP_RELEASES}/download/Uncover-Linux-x64.AppImage`,
  linuxDeb: `${APP_RELEASES}/download/Uncover-Linux-x64.deb`,
} as const
/**
 * Installer buttons always link straight to the GitHub release assets. A build
 * can set VITE_DOWNLOADS_READY=false to add a "still being published" notice
 * (used before the first release exists); otherwise the notice is hidden.
 */
export const DOWNLOADS_READY = import.meta.env.VITE_DOWNLOADS_READY !== 'false'
