'use client'

import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import ContentViewer from '@/components/ContentViewer'
import type { DemoEvent, Video } from '@/lib/types'

/**
 * Read-only renderer for a shared stack (a DemoEvent snapshot). A slim, public
 * cousin of the Hub: a topic list on the left, the selected item on the right.
 * Reuses ContentViewer so every content type (video/image/pdf/slides/embed)
 * renders exactly as it does in the booth.
 */
export default function SharedStackPlayer({
  stack,
  onItemView,
}: {
  stack: DemoEvent
  /** Fired with a monotonically increasing index each time an item is opened,
   *  plus the item itself (share analytics). */
  onItemView?: (index: number, item?: Video) => void
}) {
  const { t } = useTranslation()
  const items = useMemo(
    () => stack.topics.flatMap((tp) => tp.videos.map((v) => ({ topic: tp.name, video: v }))),
    [stack],
  )
  const [selected, setSelected] = useState<Video | null>(items[0]?.video ?? null)
  const [playing, setPlaying] = useState(true)
  const viewCount = useMemo(() => ({ n: 0 }), [])

  const open = (video: Video) => {
    setSelected(video)
    setPlaying(true)
    viewCount.n += 1
    onItemView?.(viewCount.n, video)
  }

  return (
    <div className="flex h-full min-h-0" style={{ background: 'var(--bg)', color: 'var(--text)' }}>
      {/* Topic / item rail */}
      <aside
        className="w-64 shrink-0 overflow-y-auto p-3"
        style={{ background: 'var(--panel)', borderRight: '1px solid var(--border)' }}
      >
        {stack.topics.length === 0 && (
          <p className="text-sm p-3" style={{ color: 'var(--text-muted)' }}>{t('share.stackEmpty')}</p>
        )}
        {stack.topics.map((topic) => (
          <div key={topic.id} className="mb-3">
            <div className="text-[11px] font-bold uppercase tracking-wide mb-1 px-2" style={{ color: 'var(--text-dim)' }}>
              {topic.name}
            </div>
            {topic.videos.map((video) => {
              const active = selected?.id === video.id
              return (
                <button
                  key={video.id}
                  onClick={() => open(video)}
                  className="w-full text-left px-2 py-1.5 rounded-md text-sm mb-0.5 truncate transition-colors"
                  style={{
                    background: active ? '#FA7A05' : 'transparent',
                    color: active ? '#fff' : 'var(--text)',
                  }}
                >
                  {video.title || t('share.untitledItem')}
                </button>
              )
            })}
          </div>
        ))}
      </aside>

      {/* Stage */}
      <div className="flex-1 min-w-0 relative">
        {selected ? (
          <ContentViewer
            item={selected}
            playing={playing}
            loop={false}
            onPlay={() => setPlaying(true)}
            onPause={() => setPlaying(false)}
            onEnded={() => setPlaying(false)}
          />
        ) : (
          <div className="absolute inset-0 flex items-center justify-center text-sm" style={{ color: 'var(--text-muted)' }}>
            {t('share.selectItem')}
          </div>
        )}
      </div>
    </div>
  )
}
