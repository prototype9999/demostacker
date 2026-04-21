'use client'

import { useEffect, useRef, useState, useCallback } from 'react'
import { detectContentType } from '@/lib/content-type'
import { Topic, Video, ContentType } from '@/lib/types'

interface Props {
  topics: Topic[]
  onSelect: (topic: Topic, video: Video) => void
}

const GRID_COLS = 4
const FAVORITES_KEY = 'demostacker_tile_favorites'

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

interface TileSize { colSpan: number; rowSpan: number }
interface PlacedTile extends TileSize { gridColumn: string; gridRow: string }

// Simulate CSS grid row-dense auto-placement; return explicit positions + row count
function computePlacement(sizes: TileSize[], cols: number): { placements: PlacedTile[]; totalRows: number } {
  const grid: boolean[][] = []
  const ensure = (upTo: number) => { while (grid.length <= upTo) grid.push(new Array(cols).fill(false)) }
  const fits = (c: number, r: number, cs: number, rs: number) => {
    if (c + cs > cols) return false
    ensure(r + rs - 1)
    for (let row = r; row < r + rs; row++)
      for (let col = c; col < c + cs; col++)
        if (grid[row][col]) return false
    return true
  }
  const occupy = (c: number, r: number, cs: number, rs: number) => {
    ensure(r + rs - 1)
    for (let row = r; row < r + rs; row++)
      for (let col = c; col < c + cs; col++)
        grid[row][col] = true
  }
  const findPos = (cs: number, rs: number) => {
    for (let row = 0; row < 200; row++)
      for (let col = 0; col <= cols - cs; col++)
        if (fits(col, row, cs, rs)) return { col, row }
    return { col: 0, row: 0 }
  }

  const placements: PlacedTile[] = []
  for (const { colSpan, rowSpan } of sizes) {
    const { col, row } = findPos(colSpan, rowSpan)
    occupy(col, row, colSpan, rowSpan)
    placements.push({ colSpan, rowSpan, gridColumn: `${col + 1} / span ${colSpan}`, gridRow: `${row + 1} / span ${rowSpan}` })
  }
  return { placements, totalRows: grid.length }
}

// Scaled iframe preview — ResizeObserver drives the scale so content fits the tile
function IframeThumbnail({ src }: { src: string }) {
  const wrapperRef = useRef<HTMLDivElement>(null)
  const [scale, setScale] = useState<number | null>(null)
  useEffect(() => {
    const el = wrapperRef.current
    if (!el) return
    const measure = () => { const { width } = el.getBoundingClientRect(); if (width > 0) setScale(width / 1280) }
    measure()
    const obs = new ResizeObserver(measure)
    obs.observe(el)
    return () => obs.disconnect()
  }, [])
  return (
    <div ref={wrapperRef} className="absolute inset-0 overflow-hidden pointer-events-none" style={{ zIndex: 1 }}>
      {scale && (
        <iframe src={src} style={{ width: '1280px', height: '800px', transform: `scale(${scale})`, transformOrigin: 'top left', border: 'none', opacity: 0.75 }}
          loading="lazy" tabIndex={-1} title="preview" />
      )}
    </div>
  )
}

// YouTube / Vimeo thumbnail image, or direct <video> for raw files
function VideoThumbnail({ url }: { url: string }) {
  const [thumbSrc, setThumbSrc] = useState<string | null>(null)
  const [isDirect, setIsDirect] = useState(false)
  useEffect(() => {
    const yt = url.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/)([A-Za-z0-9_-]{11})/)
    if (yt) { setThumbSrc(`https://img.youtube.com/vi/${yt[1]}/hqdefault.jpg`); return }
    const vim = url.match(/vimeo\.com\/(?:video\/)?(\d+)/)
    if (vim) {
      fetch(`https://vimeo.com/api/oembed.json?url=https://vimeo.com/${vim[1]}`)
        .then(r => r.json()).then(d => { if (d.thumbnail_url) setThumbSrc(d.thumbnail_url) }).catch(() => {})
      return
    }
    if (/\.(mp4|webm|mov|mkv)(\?|#|$)/i.test(url)) setIsDirect(true)
  }, [url])
  if (isDirect) return <video src={url} preload="metadata" muted className="absolute inset-0 w-full h-full pointer-events-none" style={{ objectFit: 'cover', opacity: 0.65, zIndex: 1 }} />
  if (thumbSrc) return <img src={thumbSrc} alt="" className="absolute inset-0 w-full h-full pointer-events-none" style={{ objectFit: 'cover', opacity: 0.65, zIndex: 1 }} /> // eslint-disable-line @next/next/no-img-element
  return null
}

export default function TilesView({ topics, onSelect }: Props) {
  const [favorites, setFavorites] = useState<Set<string>>(new Set())

  useEffect(() => {
    try {
      const raw = localStorage.getItem(FAVORITES_KEY)
      if (raw) setFavorites(new Set(JSON.parse(raw)))
    } catch {}
  }, [])

  const toggleFavorite = useCallback((videoId: string, e: React.MouseEvent) => {
    e.stopPropagation()
    setFavorites(prev => {
      const next = new Set(prev)
      next.has(videoId) ? next.delete(videoId) : next.add(videoId)
      try { localStorage.setItem(FAVORITES_KEY, JSON.stringify(Array.from(next))) } catch {}
      return next
    })
  }, [])

  const items = topics.flatMap(topic =>
    topic.videos.map(video => ({ topic, video, contentType: detectContentType(video.url, video.content_type) }))
  )

  if (items.length === 0) {
    return <div className="w-full h-full flex items-center justify-center" style={{ color: 'var(--text-dim)' }}>No demos configured</div>
  }

  // Starred tiles are large (2×2); everything else is small (1×1)
  const sizes: TileSize[] = items.map(({ video }) =>
    favorites.has(video.id) ? { colSpan: 2, rowSpan: 2 } : { colSpan: 1, rowSpan: 1 }
  )
  const { placements, totalRows } = computePlacement(sizes, GRID_COLS)

  return (
    <div
      className="w-full h-full"
      style={{ display: 'grid', gridTemplateColumns: `repeat(${GRID_COLS}, 1fr)`, gridTemplateRows: `repeat(${totalRows}, 1fr)`, gap: '5px', padding: '5px', overflow: 'hidden' }}
    >
      {items.map(({ topic, video, contentType }, i) => {
        const p = placements[i]
        const isFav = favorites.has(video.id)
        const isLarge = isFav  // only starred tiles are large
        const colors = TILE_COLORS[contentType]

        const previewSrc =
          contentType === 'slides' ? `https://view.officeapps.live.com/op/embed.aspx?src=${encodeURIComponent(video.url)}`
          : contentType === 'pdf' || contentType === 'embed' ? video.url
          : null

        return (
          <div
            key={video.id}
            onClick={() => onSelect(topic, video)}
            role="button"
            tabIndex={0}
            onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') onSelect(topic, video) }}
            className="group relative overflow-hidden rounded-xl cursor-pointer focus:outline-none transition-transform duration-150 hover:scale-[1.02] hover:shadow-2xl"
            style={{ gridColumn: p.gridColumn, gridRow: p.gridRow, background: `linear-gradient(135deg, ${colors.from} 0%, ${colors.to} 100%)`, minHeight: 0 }}
          >
            {/* Thumbnail */}
            {contentType === 'video' && <VideoThumbnail url={video.url} />}
            {previewSrc && <IframeThumbnail src={previewSrc} />}
            {contentType === 'image' && (
              <img src={video.url} alt="" className="absolute inset-0 w-full h-full pointer-events-none" style={{ objectFit: 'cover', opacity: 0.7, zIndex: 1 }} /> // eslint-disable-line @next/next/no-img-element
            )}

            {/* Center icon (visible when no thumbnail yet) */}
            <div className="absolute inset-0 flex items-center justify-center pointer-events-none" style={{ fontSize: isLarge ? '3rem' : '1.5rem', opacity: 0.2, zIndex: 2 }}>
              {TILE_ICONS[contentType]}
            </div>

            {/* Bottom label */}
            <div className="absolute bottom-0 left-0 right-0 pointer-events-none" style={{ background: 'linear-gradient(to top, rgba(0,0,0,0.75) 0%, transparent 100%)', padding: isLarge ? '40px 12px 12px' : '24px 8px 8px', zIndex: 3 }}>
              <p className="truncate mb-0.5" style={{ color: 'rgba(255,255,255,0.6)', fontSize: isLarge ? '0.75rem' : '0.6875rem' }}>{topic.name}</p>
              <p className="font-bold truncate text-white leading-tight" style={{ fontSize: isLarge ? '0.9375rem' : '0.75rem' }}>{video.title}</p>
            </div>

            {/* Type badge */}
            <div className="absolute top-2 right-2 rounded px-1.5 py-0.5 text-xs font-semibold uppercase tracking-wide pointer-events-none" style={{ background: 'rgba(0,0,0,0.45)', color: 'rgba(255,255,255,0.9)', zIndex: 3, fontSize: '0.625rem' }}>
              {contentType}
            </div>

            {/* Star / Favorite toggle */}
            <button
              onClick={e => toggleFavorite(video.id, e)}
              title={isFav ? 'Unstar tile' : 'Star to enlarge tile'}
              className="absolute top-1.5 left-1.5 flex items-center justify-center w-7 h-7 rounded-md transition-all duration-150 focus:outline-none opacity-0 group-hover:opacity-100"
              style={{ background: 'rgba(0,0,0,0.45)', color: isFav ? '#FACC15' : 'rgba(255,255,255,0.7)', fontSize: '0.875rem', zIndex: 4, opacity: isFav ? 1 : undefined }}
            >
              {isFav ? '★' : '☆'}
            </button>
          </div>
        )
      })}
    </div>
  )
}
