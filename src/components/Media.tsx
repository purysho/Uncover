import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import type { DeckRepository } from '../lib/storage'
import { sampleUrl } from '../lib/samples'
import type { ImageRef } from '../lib/types'

export interface ResolvedImage {
  url: string | null
  loading: boolean
  error: boolean
}

/**
 * Resolve an image reference to a display URL. Sample URLs are bundled assets;
 * stored images become short-lived object URLs that are revoked on cleanup.
 */
export function useImageUrl(image: ImageRef, repo: DeckRepository | null): ResolvedImage {
  const sampleSrc = image.kind === 'sample' ? sampleUrl(image.sampleId, document.baseURI) : null
  const [stored, setStored] = useState<ResolvedImage>(() =>
    sampleSrc ? { url: sampleSrc, loading: false, error: false } : { url: null, loading: true, error: false },
  )
  const key = image.kind === 'stored' ? image.key : null

  useEffect(() => {
    if (sampleSrc || !key) return
    if (!repo) {
      setStored({ url: null, loading: false, error: true })
      return
    }
    let cancelled = false
    let objectUrl: string | null = null
    setStored({ url: null, loading: true, error: false })
    repo
      .getImage(key)
      .then((blob) => {
        if (cancelled) return
        if (!blob) {
          setStored({ url: null, loading: false, error: true })
          return
        }
        objectUrl = URL.createObjectURL(blob)
        setStored({ url: objectUrl, loading: false, error: false })
      })
      .catch(() => {
        if (!cancelled) setStored({ url: null, loading: false, error: true })
      })
    return () => {
      cancelled = true
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [key, repo, sampleSrc])

  if (sampleSrc) return { url: sampleSrc, loading: false, error: false }
  return stored
}

interface ImageFrameProps {
  image: ImageRef
  repo: DeckRepository | null
  alt: string
  fit: 'contain' | 'cover'
  t: (key: 'error.imageLoad' | 'stage.loading' | 'stage.pictureAlt') => string
  className?: string
  overlayGrid?: number
  children?: ReactNode | ((board: Box) => ReactNode)
  onImageError?: () => void
}

interface Box {
  width: number
  height: number
}

/**
 * Picture frame that measures its available area and places both the image and
 * any tile layer inside the exact same displayed-image rectangle. This is what
 * keeps masks aligned through resize, zoom and orientation changes.
 */
export function ImageFrame({
  image,
  repo,
  alt,
  fit,
  t,
  className = '',
  overlayGrid,
  children,
  onImageError,
}: ImageFrameProps) {
  const frameRef = useRef<HTMLDivElement>(null)
  const [frame, setFrame] = useState<Box>({ width: 0, height: 0 })
  const resolved = useImageUrl(image, repo)

  useEffect(() => {
    const node = frameRef.current
    if (!node) return
    const measure = () => {
      const rect = node.getBoundingClientRect()
      const next = { width: Math.max(0, Math.round(rect.width * 100) / 100), height: Math.max(0, Math.round(rect.height * 100) / 100) }
      setFrame((previous) => (previous.width === next.width && previous.height === next.height ? previous : next))
    }
    measure()
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', measure)
      return () => window.removeEventListener('resize', measure)
    }
    const observer = new ResizeObserver(measure)
    observer.observe(node)
    return () => observer.disconnect()
  }, [])

  let board: Box = { width: 0, height: 0 }
  if (frame.width > 0 && frame.height > 0 && image.width > 0 && image.height > 0) {
    const ratio = image.width / image.height
    if (fit === 'cover') {
      board = { width: frame.width, height: frame.height }
    } else {
      const available = frame.width / frame.height
      board =
        available > ratio
          ? { width: frame.height * ratio, height: frame.height }
          : { width: frame.width, height: frame.width / ratio }
    }
  }

  useEffect(() => {
    if (resolved.error) onImageError?.()
  }, [resolved.error, onImageError])

  const boardStyle: CSSProperties = {
    width: `${board.width}px`,
    height: `${board.height}px`,
    visibility: board.width > 0 ? 'visible' : 'hidden',
  }

  return (
    <div ref={frameRef} className={`picture-frame ${className}`} data-fit={fit}>
      {resolved.error ? (
        <p className="frame-message frame-error" role="alert">
          {t('error.imageLoad')}
        </p>
      ) : resolved.loading || !resolved.url ? (
        <p className="frame-message" role="status">
          {t('stage.loading')}
        </p>
      ) : (
        <div className="picture-board" data-board="true" data-fit={fit} style={boardStyle}>
          <img
            src={resolved.url}
            alt={alt}
            draggable={false}
            style={{ objectFit: fit === 'cover' ? 'cover' : 'fill' }}
          />
          {overlayGrid && overlayGrid > 1 && (
            <div
              className="grid-overlay"
              aria-hidden="true"
              style={{ '--grid': overlayGrid } as CSSProperties}
            />
          )}
          {typeof children === 'function' ? children(board) : children}
        </div>
      )}
    </div>
  )
}
