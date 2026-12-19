import { describe, expect, it } from 'vitest'
import { detectPlatform, pickMacArchitecture } from '../platform'

describe('installer detection', () => {
  it('recognises desktop systems from client hints or user agents', () => {
    expect(detectPlatform('Windows', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)')).toBe('windows')
    expect(detectPlatform('', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36')).toBe('windows')
    expect(detectPlatform('macOS', 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)')).toBe('mac')
    expect(detectPlatform('', 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36')).toBe('linux')
    expect(detectPlatform('Linux', '')).toBe('linux')
  })

  it('does not recommend desktop installers on phones and tablets', () => {
    expect(detectPlatform('Linux', 'Mozilla/5.0 (Linux; Android 14; Pixel 8)')).toBe('other')
    expect(detectPlatform('iPhone', 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)')).toBe('other')
    // iPadOS reports a Mac user agent but has a touch screen.
    expect(detectPlatform('MacIntel', 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 5)).toBe('other')
    expect(detectPlatform('', '')).toBe('other')
  })

  it('picks the Intel installer only when the CPU architecture says x86', () => {
    expect(pickMacArchitecture('x86')).toBe('intel')
    expect(pickMacArchitecture('arm')).toBe('arm')
    expect(pickMacArchitecture('')).toBe('arm')
    expect(pickMacArchitecture(undefined)).toBe('arm')
  })
})
