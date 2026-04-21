'use client'

import { useEffect, useState } from 'react'
import { detectContentType } from '@/lib/content-type'
import { Topic, Video, ContentType } from '@/lib/types'

interface Props {
  topics: Topic[]
  onSelect: (topic: Topic, video: Video) => void
}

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

function VideoThumbnail({ url }: { url: string }) {
  const [thumbSrc, setThumbSrc] = useState<string | null>(null)
  const [isDirect, setIsDirect] = useState(false)

  useEffect(() => {
    // YouTube
    const ytMatch = url.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/)([A-Za-z0-9_-]{11})/)
    if (ytMatch) {
      setThumbSrc(`https://img.youtube.com/vi/${ytMatch[1]}/hqdefault.jpg`)
      return
    }

    // Vimeo
    const vimeoMatch = url.match(/vimeo\.com\/(?:video\/)?(\d+)/)
    if (vimeoMatch) {
      fetch(`https://vimeo.com/api/oembed.json?url=https://vimeo.com/${vimeoMatch[1]}`)
        .then((r) => r.json())
        .then((data) => { if (data.thumbnail_url) setThumbSrc(data.thumbnail_url) })
        .catch(() => {})
      return
    }

    // Direct video file — render video element
    if (/\.(mp4|webm|mov|mkv)(\?|#|$)/i.test(url)) {
      setIsDirect(true)
    }
  }, [url])

  if (isDirect) {
    return (
      <video
        src={url}
        preload="metadata"
        muted
        className="absolute inset-0 w-full h-full"
        style={{ objectFit: 'cover', opacity: 0.65 }}
      />
    )
  }

  if (thumbSrc) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={thumbSrc}
        alt=""
        className="absolute inset-0 w-full h-full"
        style={{ objectFit: 'cover', opacity: 0.65 }}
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

  const count = items.length
  // Choose columns so tiles form roughly a square grid — cap at 4
  const cols = count <= 2 ? count : Math.min(4, Math.ceil(Math.sqrt(count)))
  const rows = Math.ceil(count / cols)

  return (
    <div
      className="w-full h-full"
      style={{
        display: 'grid',
        gridTemplateColumns: `repeat(${cols}, 1fr)`,
        gridTemplateRows: `repeat(${rows}, 1fr)`,
        gap: '6px',
        padding: '6px',
        overflow: 'hidden',
      }}
    >
      {items.map(({ topic, video, contentType }) => {
        const colors = TILE_COLORS[contentType]
        const isVideo = contentType === 'video'

        return (
          <button
            key={video.id}
            onClick={() => onSelect(topic, video)}
            className="group relative overflow-hidden rounded-xl text-left focus:outline-none transition-transform duration-150 hover:scale-[1.02] hover:shadow-2xl"
            style={{
              background: `linear-gradient(135deg, ${colors.from} 0%, ${colors.to} 100%)`,
              minHeight: 0,
            }}
          >
            {/* Video thumbnail */}
            {isVideo && <VideoThumbnail url={video.url} />}

            {/* Dimmed icon (shows through thumbnail or on colored bg) */}
            <div
              className="absolute inset-0 flex items-center justify-center pointer-events-none"
              style={{ fontSize: '3rem', opacity: isVideo ? 0.15 : 0.2 }}
            >
              {TILE_ICONS[contentType]}
            </div>

            {/* Bottom gradient + label */}
            <div
              className="absolute bottom-0 left-0 right-0 px-3 pb-3 pt-8 pointer-events-none"
              style={{
                background: 'linear-gradient(to top, rgba(0,0,0,0.65) 0%, transparent 100%)',
              }}
            >
              <p
                className="text-xs font-medium truncate mb-0.5"
                style={{ color: 'rgba(255,255,255,0.6)' }}
              >
                {topic.name}
              </p>
              <p className="font-bold truncate text-white text-sm leading-tight">
                {video.title}
              </p>
            </div>

            {/* Type badge */}
            <div
              className="absolute top-2 right-2 rounded px-1.5 py-0.5 text-xs font-semibold uppercase tracking-wide pointer-events-none"
              style={{ background: 'rgba(0,0,0,0.4)', color: 'rgba(255,255,255,0.85)' }}
            >
              {contentType}
            </div>
          </button>
        )
      })}
    </div>
  )
}
