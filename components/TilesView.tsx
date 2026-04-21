'use client'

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

export default function TilesView({ topics, onSelect }: Props) {
  const items = topics.flatMap((topic) =>
    topic.videos.map((video) => ({
      topic,
      video,
      contentType: detectContentType(video.url, video.content_type),
    }))
  )

  return (
    <div
      className="w-full h-full overflow-y-auto"
      style={{ background: 'var(--bg)' }}
    >
      <div
        className="grid gap-3 p-4"
        style={{ gridTemplateColumns: 'repeat(4, 1fr)' }}
      >
        {items.map(({ topic, video, contentType }) => {
          const isWide = contentType === 'video' || contentType === 'embed'
          const colors = TILE_COLORS[contentType]

          return (
            <button
              key={video.id}
              onClick={() => onSelect(topic, video)}
              className="group relative overflow-hidden rounded-xl text-left focus:outline-none transition-transform duration-150 hover:scale-[1.03] hover:shadow-2xl"
              style={{
                gridColumn: isWide ? 'span 2' : 'span 1',
                aspectRatio: isWide ? '16 / 9' : '4 / 3',
                background: `linear-gradient(135deg, ${colors.from} 0%, ${colors.to} 100%)`,
              }}
            >
              {/* Icon */}
              <div
                className="absolute inset-0 flex items-center justify-center"
                style={{ fontSize: isWide ? '4rem' : '2.5rem', opacity: 0.25 }}
              >
                {TILE_ICONS[contentType]}
              </div>

              {/* Bottom label area */}
              <div
                className="absolute bottom-0 left-0 right-0 px-4 pb-4 pt-8"
                style={{
                  background: 'linear-gradient(to top, rgba(0,0,0,0.55) 0%, transparent 100%)',
                }}
              >
                <p
                  className="text-xs font-medium truncate mb-0.5"
                  style={{ color: 'rgba(255,255,255,0.65)' }}
                >
                  {topic.name}
                </p>
                <p
                  className="font-bold truncate"
                  style={{
                    color: '#fff',
                    fontSize: isWide ? '1rem' : '0.875rem',
                  }}
                >
                  {video.title}
                </p>
              </div>

              {/* Type badge */}
              <div
                className="absolute top-3 right-3 rounded px-2 py-0.5 text-xs font-semibold uppercase tracking-wide"
                style={{ background: 'rgba(0,0,0,0.35)', color: 'rgba(255,255,255,0.8)' }}
              >
                {contentType}
              </div>
            </button>
          )
        })}
      </div>
    </div>
  )
}
