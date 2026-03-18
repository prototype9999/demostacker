'use client'

import { Topic, Video } from '@/lib/types'

interface Props {
  topics: Topic[]
  activeTopic: Topic | null
  activeVideo: Video | null
  isLooping: boolean
  isPaused: boolean
  onSelectTopic: (topic: Topic) => void
  onToggleLoop: () => void
  onAnnotate: () => void
  onReset: () => void
}

export default function TopicSidebar({
  topics,
  activeTopic,
  activeVideo,
  isLooping,
  isPaused,
  onSelectTopic,
  onToggleLoop,
  onAnnotate,
  onReset,
}: Props) {
  return (
    <aside
      className="w-64 flex flex-col h-full no-select"
      style={{ backgroundColor: '#1a0d00', borderLeft: '1px solid #3d1a00' }}
    >
      {/* Topic list */}
      <div className="flex-1 overflow-y-auto sidebar-scroll">
        <div className="py-2">
          {topics.map((topic) => {
            const isActive = activeTopic?.id === topic.id
            return (
              <button
                key={topic.id}
                onClick={() => onSelectTopic(topic)}
                className="w-full text-left px-5 py-4 transition-all duration-150 border-b border-white/5 focus:outline-none"
                style={{
                  backgroundColor: isActive ? '#C87530' : 'transparent',
                  color: isActive ? '#fff' : '#e5c9a0',
                }}
                onMouseEnter={(e) => {
                  if (!isActive) {
                    e.currentTarget.style.backgroundColor = '#3d1a00'
                  }
                }}
                onMouseLeave={(e) => {
                  if (!isActive) {
                    e.currentTarget.style.backgroundColor = 'transparent'
                  }
                }}
              >
                <span className="font-semibold text-lg block">{topic.name}</span>
                {isActive && activeVideo && (
                  <span className="text-white/70 text-base mt-0.5 block truncate">
                    {activeVideo.title}
                  </span>
                )}
              </button>
            )
          })}
        </div>
      </div>

      {/* Bottom controls */}
      <div className="p-3 space-y-2 border-t border-white/10">
        <button
          onClick={onAnnotate}
          disabled={!activeVideo}
          className="w-full py-2.5 px-4 rounded font-semibold text-base transition-all duration-150 flex items-center justify-center gap-2"
          style={{
            backgroundColor: isPaused ? '#C87530' : 'transparent',
            color: isPaused ? '#fff' : '#C87530',
            border: '2px solid #C87530',
            opacity: activeVideo ? 1 : 0.3,
          }}
        >
          ✏ {isPaused ? 'Stop Annotating' : 'Annotate'}
        </button>

        <button
          onClick={onToggleLoop}
          className="w-full py-3 px-4 rounded font-semibold text-lg transition-all duration-150 flex items-center justify-center gap-2"
          style={{
            backgroundColor: isLooping ? '#C87530' : 'transparent',
            color: isLooping ? '#fff' : '#C87530',
            border: `2px solid #C87530`,
          }}
        >
          <span>{isLooping ? '⏸' : '▶'}</span>
          {isLooping ? 'Looping…' : 'Play Loop'}
        </button>

        <button
          onClick={onReset}
          className="w-full py-2.5 px-4 rounded font-medium text-lg transition-all duration-150"
          style={{
            backgroundColor: 'transparent',
            color: '#e5c9a0',
            border: '1px solid #3d1a00',
          }}
          onMouseEnter={(e) => {
            e.currentTarget.style.backgroundColor = '#3d1a00'
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.backgroundColor = 'transparent'
          }}
        >
          ↺ Reset
        </button>
      </div>
    </aside>
  )
}
