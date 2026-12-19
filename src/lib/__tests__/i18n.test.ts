import { describe, expect, it } from 'vitest'
import { createTranslator, dictionaries, LOCALES, localiseActivity, type Locale } from '../i18n'
import { makeSampleActivity } from '../samples'
import { modeLabelKey, gridSummaryKey } from '../activity'

const placeholders = (text: string): string[] => (text.match(/\{(\w+)\}/g) ?? []).sort()
const keys = (locale: Locale) => Object.keys(dictionaries[locale]).sort()

describe('localisation', () => {
  it('offers British English and Simplified Chinese', () => {
    expect([...LOCALES]).toEqual(['en-GB', 'zh-Hans'])
  })

  it('has identical key sets in both dictionaries', () => {
    expect(keys('zh-Hans')).toEqual(keys('en-GB'))
  })

  it('has no empty strings and keeps matching interpolation names', () => {
    const english = dictionaries['en-GB'] as Record<string, string>
    const chinese = dictionaries['zh-Hans'] as Record<string, string>
    for (const key of keys('en-GB')) {
      const en = english[key] as string
      const zh = chinese[key] as string
      expect(en.trim(), `en-GB ${key}`).not.toBe('')
      expect(zh.trim(), `zh-Hans ${key}`).not.toBe('')
      expect(placeholders(zh), `placeholders ${key}`).toEqual(placeholders(en))
    }
  })

  it('translates error, help, shortcut and sample content into Chinese', () => {
    const en = createTranslator('en-GB')
    const zh = createTranslator('zh-Hans')
    expect(en('error.fileTooLarge', { name: 'a.png' })).toContain('10 MB')
    expect(zh('error.fileTooLarge', { name: 'a.png' })).toContain('10 MB')
    expect(zh('error.fileTooLarge', { name: 'a.png' })).not.toBe(en('error.fileTooLarge', { name: 'a.png' }))
    expect(zh('stage.shortcutSpace')).not.toBe(en('stage.shortcutSpace'))
    expect(zh('help.title')).not.toBe(en('help.title'))
    expect(zh('sample.apple.answer')).toBe('一个红苹果')
    expect(en('sample.fireEngine.answer')).toBe('A fire engine')
    expect(zh('dialog.importBody', { name: 'x.json', count: 2 })).toContain('x.json')
    expect(zh('dialog.importBody', { name: 'x.json', count: 2 })).toContain('2')
  })

  it('leaves unknown placeholders untouched rather than printing undefined', () => {
    const en = createTranslator('en-GB')
    expect(en('status.addedImages', { other: 1 })).toContain('{count}')
  })

  it('keeps every grid and mode label available in both languages', () => {
    for (const grid of [2, 3, 4, 5, 6] as const) {
      for (const locale of LOCALES) expect(createTranslator(locale)(gridSummaryKey(grid))).toContain(`${grid}`)
    }
    for (const mode of ['manual', 'random', 'timed'] as const) {
      for (const locale of LOCALES) expect(createTranslator(locale)(modeLabelKey(mode)).length).toBeGreaterThan(1)
    }
  })

  it('localises unedited built-in samples but never translates teacher text', () => {
    const sample = makeSampleActivity('bicycle', 0, 'en-GB')
    expect(localiseActivity(sample, 'zh-Hans').answer).toBe('一辆红色的自行车')
    const edited = { ...sample, localiseSample: false, answer: 'My own answer' }
    expect(localiseActivity(edited, 'zh-Hans').answer).toBe('My own answer')
    const teacher = { ...makeSampleActivity('apple', 0, 'en-GB'), title: '老师自己的标题', answer: '苹果', localiseSample: false }
    expect(localiseActivity(teacher, 'en-GB').title).toBe('老师自己的标题')
  })
})
