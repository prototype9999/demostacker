'use client'

import { useEffect, useRef, useState } from 'react'
import { detectContentType } from '@/lib/content-type'
import { Topic, Video, ContentType } from '@/lib/types'

interface Props {
  topics: Topic[]
  onSelect: (topic: Topic, video: Video) => void
}

const GRID_COLS = 4

const TILE_COLORS: Record<ContentType, { from: string; to: string }> = {
  video:  { from: '#0078D7', to: '#005BA1' },
  embed:  { from: '#8E44AD', to: '#6C3483' },
  slides: { from: '#D24726', to: '#B03A1C' },
  pdf:    { from: '#C0392B', to: '#96281B' },
  image:  { from: '#27AE60', to: '#1E8449' },
}

const TILE_ICONS: Record<ContentType, string> = {
  video:  '▶',
  embed:  '🔗',
  slides: '📊',
  pdf:    '📄',
  image:  '🖼',
}

interface TileSize {
  colSpan: number
  rowSpan: number
}

interface PlacedTile extends TileSize {
  gridColumn: string
  gridRow: string
}

// Deterministic pseudo-random 0-99 from a string id
function seededRng(id: string): number {
  let h = 5381
  for (let i = 0; i < id.length; i++) {
    h = ((h << 5) + h) ^ id.charCodeAt(i)
  }
  return Math.abs(h) % 100
}

function getTileSize(type: ContentType, id: string): TileSize {
  const r = seededRng(id)
  switch (type) {
    case 'video':
      // Mostly large (2×2), occasionally wide (2×1)
      return r < 80 ? { colSpan: 2, rowSpan: 2 } : { colSpan: 2, rowSpan: 1 }
    case 'embed':
      // Mostly large (2×2), occasionally wide (2×1)
      return r < 70 ? { colSpan: 2, rowSpan: 2 } : { colSpan: 2, rowSpan: 1 }
    case 'slides':
      // Mix: wide (2×1), small (1×1), or tall (1×2)
      if (r < 40) return { colSpan: 2, rowSpan: 1 }
      if (r < 80) return { colSpan: 1, rowSpan: 1 }
      return { colSpan: 1, rowSpan: 2 }
    case 'pdf':
      // Mostly small (1×1) or tall (1×2)
      if (r < 50) return { colSpan: 1, rowSpan: 1 }
      if (r < 80) return { colSpan: 1, rowSpan: 2 }
      return { colSpan: 2, rowSpan: 1 }
    case 'image':
      return r < 60 ? { colSpan: 1, rowSpan: 1 } : { colSpan: 2, rowSpan: 1 }
    default:
      return { colSpan: 1, rowSpan: 1 }
  }
}

// Simulate CSS grid row-dense auto-placement and return explicit positions
function computePlacement(sizes: TileSize[], cols: number): { placements: PlacedTile[]; totalRows: number } {
  const grid: boolean[][] = []

  const ensureRows = (upTo: number) => {
    while (grid.length <= upTo) grid.push(new Array(cols).fill(false))
  }

  const fits = (c: number, r: number, cs: number, rs: number): boolean => {
    if (c + cs > cols) return false
    ensureRows(r + rs - 1)
    for (let row = r; row < r + rs; row++)
      for (let col = c; col < c + cs; col++)
        if (grid[row][col]) return false
    return true
  }

  const occupy = (c: number, r: number, cs: number, rs: number) => {
    ensureRows(r + rs - 1)
    for (let row = r; row < r + rs; row++)
      for (let col = c; col < c + cs; col++)
        grid[row][col] = true
  }

  const findPos = (cs: number, rs: number): { col: number; row: number } => {
    for (let row = 0; row < 200; row++)
      for (let col = 0; col <= cols - cs; col++)
        if (fits(col, row, cs, rs)) return { col, row }
    return { col: 0, row: 0 }
  }

  const placements: PlacedTile[] = []
  for (const { colSpan, rowSpan } of sizes) {
    const { col, row } = findPos(colSpan, rowSpan)
    occupy(col, row, colSpan, rowSpan)
    placements.push({
      colSpan,
      rowSpan,
      gridColumn: `${col + 1} / span ${colSpan}`,
      gridRow: `${row + 1} / span ${rowSpan}`,
    })
  }

  return { placements, totalRows: grid.length }
}

// Scaled-down iframe preview for PDF, slides, and embed tiles
function IframeThumbnail({ src }: { src: string }) {
  const wrapperRef = useRef<HTMLDivElement>(null)
  const [scale, setScale] = useState<number | null>(null)

  useEffect(() => {
    const el = wrapperRef.current
    if (!el) return
    const measure = () => {
      const { width } = el.getBoundingClientRect()
      if (width > 0) setScale(width / 1280)
    }
    measure()
    const obs = new ResizeObserver(measure)
    obs.observe(el)
    return () => obs.disconnect()
  }, [])

  return (
    <div ref={wrapperRef} className="absolute inset-0 overflow-hidden pointer-events-none" style={{ zIndex: 1 }}>
      {scale && (
        <iframe
          src={src}
          style={{
            width: '1280px',
            height: '800px',
            transform: `scale(${scale})`,
            transformOrigin: 'top left',
            border: 'none',
            opacity: 0.75,
          }}
          loading="lazy"
          tabIndex={-1}
          title="preview"
        />
      )}
    </div>
  )
}

// Video thumbnail from YouTube, Vimeo, or direct video src
function VideoThumbnail({ url }: { url: string }) {
  const [thumbSrc, setThumbSrc] = useState<string | null>(null)
  const [isDirect, setIsDirect] = useState(false)

  useEffect(() => {
    const yt = url.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/)([A-Za-z0-9_-]{11})/)
    if (yt) { setThumbSrc(`https://img.youtube.com/vi/${yt[1]}/hqdefault.jpg`); return }

    const vim = url.match(/vimeo\.com\/(?:video\/)?(\d+)/)
    if (vim) {
      fetch(`https://vimeo.com/api/oembed.json?url=https://vimeo.com/${vim[1]}`)
        .then((r) => r.json())
        .then((d) => { if (d.thumbnail_url) setThumbSrc(d.thumbnail_url) })
        .catch(() => {})
      return
    }

    if (/\.(mp4|webm|mov|mkv)(\?|#|$)/i.test(url)) setIsDirect(true)
  }, [url])

  if (isDirect) {
    return (
      <video
        src={url}
        preload="metadata"
        muted
        className="absolute inset-0 w-full h-full pointer-events-none"
        style={{ objectFit: 'cover', opacity: 0.65, zIndex: 1 }}
      />
    )
  }

  if (thumbSrc) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={thumbSrc}
        alt=""
        className="absolute inset-0 w-full h-full pointer-events-none"
        style={{ objectFit: 'cover', opacity: 0.65, zIndex: 1 }}
      />
    )
  }

  return null
}

export default function TilesView({ topics, onSelect }: Props) {
  const items = topics.flatMap((topic) =>
    topic.videos.map((video) => ({
      topic,
      video,
      contentType: detectContentType(video.url, video.content_type),
    }))
  )

  const sizes = items.map((item) => getTileSize(item.contentType, item.video.id))
  const { placements, totalRows } = computePlacement(sizes, GRID_COLS)

  if (items.length === 0) {
    return (
      <div className="w-full h-full flex items-center justify-center" style={{ color: 'var(--text-dim)' }}>
        No demos configured
      </div>
    )
  }

  return (
    <div
      className="w-full h-full"
      style={{
        display: 'grid',
        gridTemplateColumns: `repeat(${GRID_COLS}, 1fr)`,
        gridTemplateRows: `repeat(${totalRows}, 1fr)`,
        gap: '6px',
        padding: '6px',
        overflow: 'hidden',
      }}
    >
      {items.map(({ topic, video, contentType }, i) => {
        const p = placements[i]
        const colors = TILE_COLORS[contentType]
        const isLarge = p.colSpan >= 2 && p.rowSpan >= 2

        const previewSrc =
          contentType === 'slides'
            ? `https://view.officeapps.live.com/op/embed.aspx?src=${encodeURIComponent(video.url)}`
            : contentType === 'pdf' || contentType === 'embed'
            ? video.url
            : null

        return (
          <button
            key={video.id}
            onClick={() => onSelect(topic, video)}
            className="group relative overflow-hidden rounded-xl text-left focus:outline-none transition-transform duration-150 hover:scale-[1.02] hover:shadow-2xl"
            style={{
              gridColumn: p.gridColumn,
              gridRow: p.gridRow,
              background: `linear-gradient(135deg, ${colors.from} 0%, ${colors.to} 100%)`,
              minHeight: 0,
            }}
          >
            {/* Thumbnail layer */}
            {contentType === 'video' && <VideoThumbnail url={video.url} />}
            {previewSrc && <IframeThumbnail src={previewSrc} />}
            {contentType === 'image' && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={video.url}
                alt=""
                className="absolute inset-0 w-full h-full pointer-events-none"
                style={{ objectFit: 'cover', opacity: 0.7, zIndex: 1 }}
              />
            )}

            {/* Center icon */}
            <div
              className="absolute inset-0 flex items-center justify-center pointer-events-none"
              style={{ fontSize: isLarge ? '3.5rem' : '2rem', opacity: 0.18, zIndex: 2 }}
            >
              {TILE_ICONS[contentType]}
            </div>

            {/* Bottom label */}
            <div
              className="absolute bottom-0 left-0 right-0 px-3 pb-3 pt-10 pointer-events-none"
              style={{
                background: 'linear-gradient(to top, rgba(0,0,0,0.72) 0%, transparent 100%)',
                zIndex: 3,
              }}
            >
              <p className="text-xs font-medium truncate mb-0.5" style={{ color: 'rgba(255,255,255,0.6)' }}>
                {topic.name}
              </p>
              <p
                className="font-bold truncate text-white leading-tight"
                style={{ fontSize: isLarge ? '1rem' : '0.8125rem' }}
              >
                {video.title}
              </p>
            </div>

            {/* Type badge */}
            <div
              className="absolute top-2 right-2 rounded px-1.5 py-0.5 text-xs font-semibold uppercase tracking-wide pointer-events-none"
              style={{ background: 'rgba(0,0,0,0.45)', color: 'rgba(255,255,255,0.9)', zIndex: 3 }}
            >
              {contentType}
            </div>
          </button>
        )
      })}
    </div>
  )
}
