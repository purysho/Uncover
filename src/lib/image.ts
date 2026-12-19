export const MAX_FILE_BYTES = 10 * 1024 * 1024
export const MAX_PIXELS = 12_000_000
export const MAX_DIMENSION = 1920
export const MAX_STORED_IMAGE_BYTES = 4 * 1024 * 1024
export const MAX_DECK_STORED_BYTES = 40 * 1024 * 1024
export const MAX_BACKUP_BYTES = 60 * 1024 * 1024

export const ACCEPTED_MIME_TYPES = ['image/png', 'image/jpeg', 'image/webp'] as const
export type AcceptedMime = (typeof ACCEPTED_MIME_TYPES)[number]

export type ImageErrorCode =
  | 'error.notImage'
  | 'error.fileTooLarge'
  | 'error.unsupported'
  | 'error.corrupt'
  | 'error.dimensions'
  | 'error.megapixels'
  | 'error.processing'
  | 'error.imageRead'

export interface ImageProblem {
  code: ImageErrorCode
  name: string
  vars?: Record<string, string | number>
}

export class ImageError extends Error {
  readonly code: ImageErrorCode
  readonly vars: Record<string, string | number> | undefined
  readonly fileName: string
  constructor(problem: ImageProblem) {
    super(problem.code)
    this.name = 'ImageError'
    this.code = problem.code
    this.fileName = problem.name
    this.vars = problem.vars
  }
}

const startsWith = (bytes: Uint8Array, signature: readonly number[], offset = 0): boolean =>
  signature.every((value, index) => bytes[offset + index] === value)

const ASCII = (text: string): number[] => Array.from(text, (character) => character.charCodeAt(0))

/** Detect the real container format from magic bytes rather than trusting a MIME type. */
export const sniffImageMime = (bytes: Uint8Array): AcceptedMime | null => {
  if (startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return 'image/png'
  if (startsWith(bytes, [0xff, 0xd8, 0xff])) return 'image/jpeg'
  if (startsWith(bytes, ASCII('RIFF')) && startsWith(bytes, ASCII('WEBP'), 8)) return 'image/webp'
  return null
}

const readU16BE = (bytes: Uint8Array, offset: number): number =>
  ((bytes[offset] ?? 0) << 8) | (bytes[offset + 1] ?? 0)
const readU16LE = (bytes: Uint8Array, offset: number): number =>
  (bytes[offset] ?? 0) | ((bytes[offset + 1] ?? 0) << 8)
const readU24LE = (bytes: Uint8Array, offset: number): number =>
  (bytes[offset] ?? 0) | ((bytes[offset + 1] ?? 0) << 8) | ((bytes[offset + 2] ?? 0) << 16)

export interface Dimensions {
  width: number
  height: number
}

const validDimensions = (width: number, height: number): Dimensions | null =>
  Number.isInteger(width) && Number.isInteger(height) && width > 0 && height > 0 ? { width, height } : null

const pngDimensions = (bytes: Uint8Array): Dimensions | null => {
  if (bytes.length < 24) return null
  if (!startsWith(bytes, ASCII('IHDR'), 12)) return null
  return validDimensions(
    ((bytes[16] ?? 0) << 24 | (bytes[17] ?? 0) << 16 | (bytes[18] ?? 0) << 8 | (bytes[19] ?? 0)) >>> 0,
    ((bytes[20] ?? 0) << 24 | (bytes[21] ?? 0) << 16 | (bytes[22] ?? 0) << 8 | (bytes[23] ?? 0)) >>> 0,
  )
}

const JPEG_SOF_MARKERS = new Set([0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf])

const jpegDimensions = (bytes: Uint8Array): Dimensions | null => {
  let offset = 2
  while (offset + 3 < bytes.length) {
    if (bytes[offset] !== 0xff) {
      offset += 1
      continue
    }
    let marker = bytes[offset + 1] ?? 0
    while (marker === 0xff && offset + 2 < bytes.length) {
      offset += 1
      marker = bytes[offset + 1] ?? 0
    }
    offset += 2
    if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) continue
    if (marker === 0xd9 || marker === 0xda) return null
    if (offset + 1 >= bytes.length) return null
    const length = readU16BE(bytes, offset)
    if (length < 2 || offset + length > bytes.length) return null
    if (JPEG_SOF_MARKERS.has(marker)) {
      if (length < 7) return null
      return validDimensions(readU16BE(bytes, offset + 5), readU16BE(bytes, offset + 3))
    }
    offset += length
  }
  return null
}

const webpDimensions = (bytes: Uint8Array): Dimensions | null => {
  if (bytes.length < 30) return null
  const chunk = String.fromCharCode(...bytes.slice(12, 16))
  if (chunk === 'VP8 ') {
    if (!startsWith(bytes, [0x9d, 0x01, 0x2a], 23)) return null
    return validDimensions(readU16LE(bytes, 26) & 0x3fff, readU16LE(bytes, 28) & 0x3fff)
  }
  if (chunk === 'VP8L') {
    if (bytes[20] !== 0x2f) return null
    const bits = (bytes[21] ?? 0) | ((bytes[22] ?? 0) << 8) | ((bytes[23] ?? 0) << 16) | ((bytes[24] ?? 0) << 24)
    return validDimensions((bits & 0x3fff) + 1, ((bits >>> 14) & 0x3fff) + 1)
  }
  if (chunk === 'VP8X') {
    return validDimensions(readU24LE(bytes, 24) + 1, readU24LE(bytes, 27) + 1)
  }
  return null
}

export const readImageDimensions = (bytes: Uint8Array, mime: AcceptedMime): Dimensions | null => {
  if (mime === 'image/png') return pngDimensions(bytes)
  if (mime === 'image/jpeg') return jpegDimensions(bytes)
  return webpDimensions(bytes)
}

export interface ValidatedImageHeader extends Dimensions {
  mime: AcceptedMime
}

/**
 * Pure pre-flight validation used before any browser decoding takes place.
 * Returns a problem instead of throwing so callers can show every failed file.
 */
export const validateImageHeader = (
  name: string,
  bytes: Uint8Array,
  declaredSize = bytes.length,
  declaredType = '',
): ValidatedImageHeader | ImageProblem => {
  if (declaredSize > MAX_FILE_BYTES) return { code: 'error.fileTooLarge', name }
  if (bytes.length === 0 || declaredSize === 0) return { code: 'error.corrupt', name }
  const mime = sniffImageMime(bytes)
  if (!mime) {
    const declared = declaredType.toLowerCase()
    // Other picture formats (SVG, GIF, HEIC...) get "unsupported"; anything else
    // — including text renamed to .png — is simply not a picture we accept.
    const unsupportedImage =
      declared.startsWith('image/') && !(ACCEPTED_MIME_TYPES as readonly string[]).includes(declared)
    return { code: unsupportedImage ? 'error.unsupported' : 'error.notImage', name }
  }
  const dimensions = readImageDimensions(bytes, mime)
  if (!dimensions) return { code: 'error.corrupt', name }
  if (dimensions.width > 100_000 || dimensions.height > 100_000) return { code: 'error.dimensions', name }
  if (dimensions.width * dimensions.height > MAX_PIXELS) {
    return { code: 'error.megapixels', name, vars: { mp: (dimensions.width * dimensions.height / 1_000_000).toFixed(1) } }
  }
  return { mime, ...dimensions }
}

export const isImageProblem = (value: ValidatedImageHeader | ImageProblem): value is ImageProblem => 'code' in value

export interface ProcessedImage {
  blob: Blob
  mime: 'image/webp' | 'image/jpeg' | 'image/png'
  width: number
  height: number
  bytes: number
  originalWidth: number
  originalHeight: number
}

const readHeaderSlice = async (file: Blob, size: number): Promise<Uint8Array> =>
  new Uint8Array(await file.slice(0, Math.min(size, 1024 * 1024)).arrayBuffer())

const blobFromCanvas = (canvas: HTMLCanvasElement, type: string, quality: number): Promise<Blob> =>
  new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('Canvas encoding failed'))),
      type,
      quality,
    )
  })

/** Validate dimensions before decoding, then check the decoded size as a second guard. */
export const prepareImage = async (file: Blob, name: string): Promise<ProcessedImage> => {
  if (file.size > MAX_FILE_BYTES) throw new ImageError({ code: 'error.fileTooLarge', name })
  if (file.size === 0) throw new ImageError({ code: 'error.corrupt', name })

  let header: Uint8Array
  try {
    header = await readHeaderSlice(file, file.size)
  } catch {
    throw new ImageError({ code: 'error.imageRead', name })
  }
  const declaredType = typeof file.type === 'string' ? file.type : ''
  const result = validateImageHeader(name, header, file.size, declaredType)
  if (isImageProblem(result)) throw new ImageError(result)

  let bitmap: ImageBitmap
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })
  } catch {
    throw new ImageError({ code: 'error.corrupt', name })
  }

  try {
    if (bitmap.width <= 0 || bitmap.height <= 0) throw new ImageError({ code: 'error.dimensions', name })
    if (bitmap.width * bitmap.height > MAX_PIXELS) {
      throw new ImageError({
        code: 'error.megapixels',
        name,
        vars: { mp: (bitmap.width * bitmap.height / 1_000_000).toFixed(1) },
      })
    }

    const scale = Math.min(1, MAX_DIMENSION / Math.max(bitmap.width, bitmap.height))
    const width = Math.max(1, Math.round(bitmap.width * scale))
    const height = Math.max(1, Math.round(bitmap.height * scale))

    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const context = canvas.getContext('2d', { alpha: true })
    if (!context) throw new ImageError({ code: 'error.processing', name })
    context.imageSmoothingEnabled = true
    context.imageSmoothingQuality = 'high'
    // A white ground keeps transparent pixels readable if we fall back to JPEG.
    context.fillStyle = '#ffffff'
    context.fillRect(0, 0, width, height)
    context.drawImage(bitmap, 0, 0, width, height)

    let output: { blob: Blob; mime: ProcessedImage['mime'] } | null = null
    for (const quality of [0.9, 0.82, 0.72, 0.62]) {
      try {
        const webp = await blobFromCanvas(canvas, 'image/webp', quality)
        if (webp.size > 0) {
          output = { blob: webp, mime: 'image/webp' }
          if (webp.size <= MAX_STORED_IMAGE_BYTES) break
        }
      } catch {
        // Try the widely supported JPEG encoder below.
      }
    }
    if (!output || output.blob.size > MAX_STORED_IMAGE_BYTES) {
      let fallback: Blob | null = null
      for (const quality of [0.88, 0.78, 0.68, 0.55]) {
        fallback = await blobFromCanvas(canvas, 'image/jpeg', quality)
        if (fallback.size <= MAX_STORED_IMAGE_BYTES) break
      }
      if (!fallback || fallback.size === 0 || fallback.size > MAX_STORED_IMAGE_BYTES) {
        throw new ImageError({ code: 'error.processing', name })
      }
      output = { blob: fallback, mime: 'image/jpeg' }
    }

    return {
      blob: output.blob,
      mime: output.mime,
      width,
      height,
      bytes: output.blob.size,
      originalWidth: bitmap.width,
      originalHeight: bitmap.height,
    }
  } finally {
    bitmap.close()
  }
}

export const formatMegabytes = (bytes: number): string => `${(bytes / (1024 * 1024)).toFixed(1)} MB`
export const totalStoredBytes = (entries: readonly { image: { kind: string; size?: number } }[]): number =>
  entries.reduce((total, entry) => total + (entry.image.kind === 'stored' ? (entry.image.size ?? 0) : 0), 0)
