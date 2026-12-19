import { describe, expect, it } from 'vitest'
import { APP_RELEASE_NOTES, APP_REPOSITORY, APP_VERSION, DOWNLOAD_ASSETS } from '../version'

describe('download links', () => {
  it('points every installer at the exact asset name in the latest release', () => {
    const expected = {
      windows: 'Uncover-Windows-x64.exe',
      macArm: 'Uncover-macOS-arm64.dmg',
      macIntel: 'Uncover-macOS-x64.dmg',
      linuxAppImage: 'Uncover-Linux-x64.AppImage',
      linuxDeb: 'Uncover-Linux-x64.deb',
    }
    for (const [key, asset] of Object.entries(expected)) {
      expect(DOWNLOAD_ASSETS[key as keyof typeof DOWNLOAD_ASSETS]).toBe(
        `https://github.com/purysho/Uncover/releases/latest/download/${asset}`,
      )
    }
  })

  it('builds the release notes link from the app version', () => {
    expect(APP_REPOSITORY).toBe('https://github.com/purysho/Uncover')
    expect(APP_RELEASE_NOTES).toBe(`${APP_REPOSITORY}/releases/tag/v${APP_VERSION}`)
  })
})
