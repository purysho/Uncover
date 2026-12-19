import { describe, expect, it } from 'vitest'
import {
  isImageProblem,
  MAX_FILE_BYTES,
  MAX_PIXELS,
  readImageDimensions,
  sniffImageMime,
  validateImageHeader,
} from '../image'

const png = (width: number, height: number): Uint8Array => {
  const bytes = new Uint8Array(33)
  bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52])
  const view = new DataView(bytes.buffer)
  view.setUint32(16, width)
  view.setUint32(20, height)
  return bytes
}

const jpeg = (width: number, height: number): Uint8Array => {
  const bytes = new Uint8Array(24)
  bytes.set([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x04, 0x00, 0x00, 0xff, 0xc0, 0x00, 0x0b, 8])
  const view = new DataView(bytes.buffer)
  // SOF0 payload: length (10-11), precision (12), height (13-14), width (15-16)
  view.setUint16(13, height)
  view.setUint16(15, width)
  return bytes
}

const webpVp8x = (width: number, height: number): Uint8Array => {
  const bytes = new Uint8Array(30)
  bytes.set([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50, 0x56, 0x50, 0x38, 0x58], 0)
  const view = new DataView(bytes.buffer)
  view.setUint16(24, width - 1, true)
  view.setUint16(27, height - 1, true)
  return bytes
}

describe('image format sniffing', () => {
  it('detects PNG, JPEG and WebP from magic bytes only', () => {
    expect(sniffImageMime(png(10, 10))).toBe('image/png')
    expect(sniffImageMime(jpeg(10, 10))).toBe('image/jpeg')
    expect(sniffImageMime(webpVp8x(10, 10))).toBe('image/webp')
  })

  it('rejects SVG, HTML, GIF and arbitrary text', () => {
    const encoder = new TextEncoder()
    expect(sniffImageMime(encoder.encode('<svg xmlns="http://www.w3.org/2000/svg"></svg>'))).toBeNull()
    expect(sniffImageMime(encoder.encode('<html><script>alert(1)</script></html>'))).toBeNull()
    expect(sniffImageMime(new Uint8Array([0x47, 0x49, 0x46, 0x38, 0x39, 0x61, 1, 0, 1, 0]))).toBeNull()
    expect(sniffImageMime(new Uint8Array([1, 2, 3, 4]))).toBeNull()
  })
})

describe('image header dimensions', () => {
  it('reads PNG, JPEG and WebP dimensions', () => {
    expect(readImageDimensions(png(1920, 1080), 'image/png')).toEqual({ width: 1920, height: 1080 })
    expect(readImageDimensions(jpeg(800, 600), 'image/jpeg')).toEqual({ width: 800, height: 600 })
    expect(readImageDimensions(webpVp8x(1200, 750), 'image/webp')).toEqual({ width: 1200, height: 750 })
  })

  it('reports truncated or corrupt headers', () => {
    expect(readImageDimensions(png(10, 10).slice(0, 20), 'image/png')).toBeNull()
    expect(readImageDimensions(new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 2]), 'image/jpeg')).toBeNull()
    expect(readImageDimensions(webpVp8x(10, 10).slice(0, 20), 'image/webp')).toBeNull()
  })
})

describe('pre-flight validation', () => {
  it('accepts valid dimensions inside the limits', () => {
    const result = validateImageHeader('photo.png', png(1200, 750))
    expect(isImageProblem(result)).toBe(false)
    if (!isImageProblem(result)) {
      expect(result.mime).toBe('image/png')
      expect(result.width).toBe(1200)
    }
  })

  it('returns actionable problems for unsupported, empty, oversized and huge images', () => {
    const encoder = new TextEncoder()
    expect(validateImageHeader('notes.png', encoder.encode('hello'), 5, 'image/png')).toEqual({ code: 'error.notImage', name: 'notes.png' })
    expect(validateImageHeader('vector.svg', encoder.encode('<svg/>'), 6, 'image/svg+xml')).toEqual({
      code: 'error.unsupported',
      name: 'vector.svg',
    })
    expect(validateImageHeader('empty.png', new Uint8Array(0), 0, 'image/png')).toEqual({ code: 'error.corrupt', name: 'empty.png' })
    expect(validateImageHeader('huge.png', png(10, 10), MAX_FILE_BYTES + 1, 'image/png')).toEqual({
      code: 'error.fileTooLarge',
      name: 'huge.png',
    })
    expect(validateImageHeader('broken.png', png(10, 10).slice(0, 18))).toEqual({ code: 'error.corrupt', name: 'broken.png' })
    const tooManyPixels = validateImageHeader('panorama.jpg', jpeg(6000, 3000))
    expect(typeof tooManyPixels === 'object' && 'code' in tooManyPixels && tooManyPixels.code).toBe('error.megapixels')
    expect(png(6000, 3000).length * 8).toBeLessThan(MAX_FILE_BYTES)
    expect(MAX_PIXELS).toBe(12_000_000)
    // Exactly at the limit is accepted.
    expect(isImageProblem(validateImageHeader('exact.png', png(4000, 3000)))).toBe(false)
    // Pixels, not file size, decide once the header is large enough.
    expect(isImageProblem(validateImageHeader('big-but-fine.webp', webpVp8x(1920, 1920)))).toBe(false)
  })
})
