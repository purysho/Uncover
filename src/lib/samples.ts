import { createTranslator, type Locale } from './i18n'
import type { Activity, SampleId } from './types'

export interface SampleDefinition {
  id: SampleId
  file: string
  width: number
  height: number
  theme: string
}

export const SAMPLE_DEFINITIONS: readonly SampleDefinition[] = [
  { id: 'bicycle', file: 'samples/bicycle.png', width: 1200, height: 750, theme: 'mint' },
  { id: 'apple', file: 'samples/apple.png', width: 1200, height: 750, theme: 'amber' },
  { id: 'fire-engine', file: 'samples/fire-engine.png', width: 1200, height: 750, theme: 'sky' },
]

export const getSample = (id: SampleId): SampleDefinition => {
  const sample = SAMPLE_DEFINITIONS.find((item) => item.id === id)
  if (!sample) throw new Error(`Unknown sample: ${id}`)
  return sample
}

export const sampleUrl = (id: SampleId, base: string): string => {
  const sample = getSample(id)
  // Resolve against document.baseURI so both /Uncover/ and /Uncover/index.html work.
  return new URL(sample.file, base).href
}

export const sampleClues = (id: SampleId, locale: Locale) => {
  const t = createTranslator(locale)
  const prefix = id === 'fire-engine' ? 'sample.fireEngine' : `sample.${id}`
  return {
    title: t(`${prefix}.title` as Parameters<typeof t>[0]),
    question: t(`${prefix}.question` as Parameters<typeof t>[0]),
    hint: t(`${prefix}.hint` as Parameters<typeof t>[0]),
    answer: t(`${prefix}.answer` as Parameters<typeof t>[0]),
    description: t(`${prefix}.description` as Parameters<typeof t>[0]),
  }
}

export const makeSampleActivity = (id: SampleId, order: number, locale: Locale, idSuffix = ''): Activity => {
  const sample = getSample(id)
  const clues = sampleClues(id, locale)
  const now = Date.now()
  return {
    id: `sample-${id}${idSuffix}`,
    title: clues.title,
    image: { kind: 'sample', sampleId: id, width: sample.width, height: sample.height },
    question: clues.question,
    hint: clues.hint,
    answer: clues.answer,
    description: clues.description,
    grid: 4,
    mode: 'manual',
    intervalSeconds: 6,
    seed: id === 'bicycle' ? 101 : id === 'apple' ? 202 : 303,
    fit: 'contain',
    localiseSample: true,
    order,
    createdAt: now,
    updatedAt: now,
  }
}

export const makeSampleDeck = (locale: Locale): Activity[] =>
  SAMPLE_DEFINITIONS.map((sample, index) => makeSampleActivity(sample.id, index, locale))
