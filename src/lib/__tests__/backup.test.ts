import { describe, expect, it } from 'vitest'
import { createBackup, base64ToBytes, bytesToBase64, parseBackup, serialiseBackup } from '../backup'
import { makeSampleActivity, makeSampleDeck } from '../samples'
import type { Activity } from '../types'

// A valid 1×1 transparent PNG used only as a synthetic fixture.
const ONE_PIXEL_PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII='

const pngBytes = () => base64ToBytes(ONE_PIXEL_PNG_BASE64) as Uint8Array
const pngBlob = () => new Blob([pngBytes().buffer as ArrayBuffer], { type: 'image/png' })

const storedActivity = (order: number): Activity => {
  const now = 1_700_000_000_000
  return {
    id: `activity-${order}`,
    title: 'Synthetic picture',
    image: { kind: 'stored', key: `img-${order}`, width: 1, height: 1, mime: 'image/png', size: pngBytes().length },
    question: 'What is it?',
    hint: 'Tiny',
    answer: 'A pixel',
    description: 'A one pixel image.',
    grid: 3,
    mode: 'random',
    intervalSeconds: 8,
    seed: 4242,
    fit: 'contain',
    localiseSample: false,
    order,
    createdAt: now,
    updatedAt: now,
  }
}

const backupFrom = async () => {
  const first = storedActivity(0)
  const second = makeSampleActivity('apple', 1, 'en-GB', '-copy')
  const third = makeSampleActivity('fire-engine', 2, 'en-GB')
  const activities = [first, second, third]
  return createBackup(activities, async (key) => (key === 'img-0' ? pngBlob() : null))
}

describe('base64 helpers', () => {
  it('round-trips bytes', () => {
    const bytes = new Uint8Array([0, 1, 2, 250, 255, 128])
    expect(Array.from(base64ToBytes(bytesToBase64(bytes)) ?? [])).toEqual(Array.from(bytes))
  })

  it('rejects malformed base64', () => {
    expect(base64ToBytes('not base64!')).toBeNull()
    expect(base64ToBytes('abc')).toBeNull()
    expect(base64ToBytes('')).toBeNull()
  })
})

describe('backup round trip', () => {
  it('exports and re-imports a versioned deck with stored and sample pictures', async () => {
    const backup = await backupFrom()
    expect(backup.format).toBe('uncover-deck')
    expect(backup.version).toBe(1)
    expect(backup.activities).toHaveLength(3)
    expect(backup.activities[0]?.image.kind).toBe('stored')
    expect(backup.activities[1]?.image.kind).toBe('sample')

    const parsed = parseBackup(serialiseBackup(backup))
    expect(parsed.ok).toBe(true)
    if (!parsed.ok) return
    expect(parsed.count).toBe(3)
    expect(parsed.deck.activities).toHaveLength(3)
    expect(parsed.deck.images.size).toBe(1)
    const stored = parsed.deck.activities[0]
    expect(stored?.title).toBe('Synthetic picture')
    expect(stored?.grid).toBe(3)
    expect(stored?.mode).toBe('random')
    expect(stored?.seed).toBe(4242)
    expect(stored?.image.kind).toBe('stored')
    const key = stored?.image.kind === 'stored' ? stored.image.key : ''
    const blob = parsed.deck.images.get(key)
    expect(blob).toBeInstanceOf(Blob)
    expect(blob?.size).toBe(pngBytes().length)
    expect(Array.from(new Uint8Array(await (blob as Blob).arrayBuffer()))).toEqual(Array.from(pngBytes()))
    // Fresh ids so an import can be added beside its source deck.
    expect(stored?.id).not.toBe('activity-0')
    expect(parsed.deck.activities.map((a: Activity) => a.order)).toEqual([0, 1, 2])
  })

  it('fails export when a stored blob is missing', async () => {
    await expect(createBackup([storedActivity(0)], async () => null)).rejects.toThrow()
  })
})

describe('backup rejection is atomic', () => {
  const mutate = async (change: (raw: Record<string, unknown>) => void) => {
    const raw = JSON.parse(serialiseBackup(await backupFrom())) as Record<string, unknown>
    change(raw)
    return parseBackup(JSON.stringify(raw))
  }

  it('rejects non-JSON, wrong format, wrong version and empty activity lists', async () => {
    expect(parseBackup('not json')).toEqual({ ok: false, code: 'error.importJson' })
    expect(parseBackup('[]')).toEqual({ ok: false, code: 'error.importJson' })
    expect(parseBackup('')).toEqual({ ok: false, code: 'error.importRead' })
    expect(await mutate((raw) => (raw.format = 'other-deck'))).toEqual({ ok: false, code: 'error.importJson' })
    expect(await mutate((raw) => (raw.version = 2))).toEqual({ ok: false, code: 'error.importVersion' })
    expect(await mutate((raw) => (raw.version = '1'))).toEqual({ ok: false, code: 'error.importVersion' })
    expect(await mutate((raw) => (raw.activities = []))).toEqual({ ok: false, code: 'error.importSchema' })
  })

  it('rejects invalid fields anywhere in the deck', async () => {
    expect(
      await mutate((raw) => {
        const activities = raw.activities as Array<Record<string, unknown>>
        if (activities[0]) activities[0].grid = 7
      }),
    ).toEqual({ ok: false, code: 'error.importSchema' })
    expect(
      await mutate((raw) => {
        const activities = raw.activities as Array<Record<string, unknown>>
        if (activities[0]) activities[0].answer = 42
      }),
    ).toEqual({ ok: false, code: 'error.importSchema' })
    expect(
      await mutate((raw) => {
        const activities = raw.activities as Array<Record<string, unknown>>
        if (activities[0]) activities[0].mode = 'auto'
      }),
    ).toEqual({ ok: false, code: 'error.importSchema' })
    expect(
      await mutate((raw) => {
        raw.activities = new Array(13).fill(null).map(() => ({ title: 'x' }))
      }),
    ).toEqual({ ok: false, code: 'error.importSchema' })
  })

  it('rejects tampered, mismatched or oversized image data', async () => {
    const tamper = async (change: (image: Record<string, unknown>) => void) =>
      mutate((raw) => {
        const activities = raw.activities as Array<{ image: Record<string, unknown> }>
        const image = activities[0]?.image
        if (image) change(image)
      })

    expect(await tamper((image) => (image.data = '!!!!'))).toEqual({ ok: false, code: 'error.importImage' })
    // Valid base64 that is not a PNG.
    expect(await tamper((image) => (image.data = bytesToBase64(new TextEncoder().encode('<svg></svg>'))))).toEqual({
      ok: false,
      code: 'error.importImage',
    })
    expect(await tamper((image) => (image.mime = 'image/webp'))).toEqual({ ok: false, code: 'error.importImage' })
    expect(await tamper((image) => (image.size = 99))).toEqual({ ok: false, code: 'error.importImage' })
    expect(await tamper((image) => (image.width = 2))).toEqual({ ok: false, code: 'error.importImage' })
    // A single re-encoded image may not exceed the 4 MB stored-image budget.
    expect(
      await tamper((image) => {
        image.size = 4 * 1024 * 1024 + 1
      }),
    ).toEqual({ ok: false, code: 'error.importImage' })
    // Encoded data longer than the per-image base64 bound is refused before decoding.
    expect(await tamper((image) => (image.data = 'A'.repeat(6 * 1024 * 1024)))).toEqual({
      ok: false,
      code: 'error.importImage',
    })
  })

  it('rejects a backup larger than the byte cap without parsing it', () => {
    const huge = 'x'.repeat(61 * 1024 * 1024)
    expect(parseBackup(huge)).toEqual({ ok: false, code: 'error.importLimit' })
  })
})

describe('sample deck', () => {
  it('contains the three bundled, bilingual demonstration activities', () => {
    const en = makeSampleDeck('en-GB')
    const zh = makeSampleDeck('zh-Hans')
    expect(en.map((a) => a.image.kind === 'sample' && a.image.sampleId)).toEqual(['bicycle', 'apple', 'fire-engine'])
    expect(en[0]?.answer).toBe('A red bicycle')
    expect(zh[0]?.answer).toBe('一辆红色的自行车')
    for (const deck of [en, zh]) {
      for (const activity of deck) {
        expect(activity.localiseSample).toBe(true)
        expect(activity.question.length).toBeGreaterThan(10)
        expect(activity.hint.length).toBeGreaterThan(5)
        expect(activity.answer.length).toBeGreaterThan(3)
        expect(activity.description.length).toBeGreaterThan(20)
      }
    }
  })
})
