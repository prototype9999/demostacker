'use client'

import { useState, useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { Topic, Video } from '@/lib/types'

interface Props {
  topics: Topic[]
  activeTopic: Topic | null
  activeVideo: Video | null
  isLooping: boolean
  annotating: boolean
  onSelectTopic: (topic: Topic) => void
  onSelectVideo: (video: Video) => void
  onToggleLoop: () => void
  onAnnotate: () => void
  onReset: () => void
}

export default function TopicSidebar({
  topics,
  activeTopic,
  activeVideo,
  isLooping,
  annotating,
  onSelectTopic,
  onSelectVideo,
  onToggleLoop,
  onAnnotate,
  onReset,
}: Props) {
  const { t } = useTranslation()
  const [expandedTopicId, setExpandedTopicId] = useState<string | null>(
    activeTopic?.id ?? null
  )

  // Keep expanded topic in sync when activeTopic changes externally (e.g. on load)
  useEffect(() => {
    if (activeTopic && activeTopic.videos.length > 1) {
      setExpandedTopicId(activeTopic.id)
    }
  }, [activeTopic?.id])

  function handleTopicClick(topic: Topic) {
    if (topic.videos.length <= 1) {
      // Single-video topic: just select it directly
      onSelectTopic(topic)
      setExpandedTopicId(topic.id)
    } else {
      // Multi-video topic: toggle expansion
      const willExpand = expandedTopicId !== topic.id
      setExpandedTopicId(willExpand ? topic.id : null)
      if (willExpand) {
        onSelectTopic(topic)
      }
    }
  }

  return (
    <aside
      className="w-64 flex flex-col h-full no-select"
      style={{ backgroundColor: 'var(--hub-sidebar-bg)', borderLeft: '1px solid var(--hub-sidebar-border)' }}
    >
      {/* Topic list */}
      <div className="flex-1 overflow-y-auto sidebar-scroll">
        <div className="py-2">
          {topics.map((topic) => {
            const isActive = activeTopic?.id === topic.id
            const isExpanded = expandedTopicId === topic.id
            const hasSubtopics = topic.videos.length > 1

            return (
              <div key={topic.id}>
                {/* Topic row */}
                <button
                  onClick={() => handleTopicClick(topic)}
                  className="w-full text-left px-5 py-4 transition-all duration-150 border-b border-white/5 focus:outline-none flex items-center justify-between"
                  style={{
                    backgroundColor: isActive && !isExpanded ? '#FA7A05' : isActive ? 'var(--hub-sidebar-active-expanded)' : 'transparent',
                    color: isActive && !isExpanded ? '#fff' : isActive ? 'var(--hub-sidebar-active-expanded-text)' : 'var(--hub-text-warm)',
                  }}
                  onMouseEnter={(e) => {
                    if (!isActive) {
                      e.currentTarget.style.backgroundColor = 'var(--hub-sidebar-hover)'
                    }
                  }}
                  onMouseLeave={(e) => {
                    if (!isActive) {
                      e.currentTarget.style.backgroundColor = 'transparent'
                    } else if (isExpanded) {
                      e.currentTarget.style.backgroundColor = 'var(--hub-sidebar-active-expanded)'
                    }
                  }}
                >
                  <span className="font-semibold text-lg block">{topic.name}</span>
                  {hasSubtopics && (
                    <span
                      className="text-sm ml-2 flex-shrink-0 transition-transform duration-150"
                      style={{
                        color: isActive ? '#fff' : '#FA7A05',
                        transform: isExpanded ? 'rotate(90deg)' : 'rotate(0deg)',
                        display: 'inline-block',
                      }}
                    >
                      ▶
                    </span>
                  )}
                </button>

                {/* Subtopics (videos) */}
                {hasSubtopics && isExpanded && (
                  <div style={{ backgroundColor: 'var(--hub-sidebar-subtopic-bg)' }}>
                    {topic.videos.map((video, idx) => {
                      const isVideoActive = activeVideo?.id === video.id
                      return (
                        <button
                          key={video.id}
                          onClick={() => {
                            if (!isActive) onSelectTopic(topic)
                            onSelectVideo(video)
                          }}
                          className="w-full text-left transition-all duration-150 focus:outline-none flex items-center"
                          style={{
                            paddingLeft: '28px',
                            paddingRight: '16px',
                            paddingTop: '10px',
                            paddingBottom: '10px',
                            borderBottom: idx < topic.videos.length - 1 ? '1px solid rgba(255,255,255,0.04)' : undefined,
                            backgroundColor: isVideoActive ? '#FA7A05' : 'transparent',
                            color: isVideoActive ? '#fff' : 'var(--hub-text-warm-dim)',
                          }}
                          onMouseEnter={(e) => {
                            if (!isVideoActive) {
                              e.currentTarget.style.backgroundColor = 'var(--hub-sidebar-hover)'
                            }
                          }}
                          onMouseLeave={(e) => {
                            if (!isVideoActive) {
                              e.currentTarget.style.backgroundColor = 'transparent'
                            }
                          }}
                        >
                          {/* Tree line indicator */}
                          <span
                            className="mr-2 flex-shrink-0 text-xs"
                            style={{ color: isVideoActive ? '#fff' : '#FA7A05', opacity: 0.7 }}
                          >
                            {idx === topic.videos.length - 1 ? '└' : '├'}
                          </span>
                          <span className="text-sm font-medium truncate">{video.title}</span>
                        </button>
                      )
                    })}
                  </div>
                )}
              </div>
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
            backgroundColor: annotating ? '#FA7A05' : 'transparent',
            color: annotating ? '#fff' : '#FA7A05',
            border: '2px solid #FA7A05',
            opacity: activeVideo ? 1 : 0.3,
          }}
        >
          ✏ {annotating ? t('sidebar.stopAnnotating') : t('sidebar.annotate')}
        </button>

        <button
          onClick={onToggleLoop}
          className="w-full py-3 px-4 rounded font-semibold text-lg transition-all duration-150 flex items-center justify-center gap-2"
          style={{
            backgroundColor: isLooping ? '#FA7A05' : 'transparent',
            color: isLooping ? '#fff' : '#FA7A05',
            border: `2px solid #FA7A05`,
          }}
        >
          <span>{isLooping ? '⏸' : '▶'}</span>
          {isLooping ? t('sidebar.looping') : t('sidebar.playLoop')}
        </button>

        <button
          onClick={onReset}
          className="w-full py-2.5 px-4 rounded font-medium text-lg transition-all duration-150"
          style={{
            backgroundColor: 'transparent',
            color: 'var(--hub-text-warm)',
            border: '1px solid var(--hub-sidebar-border)',
          }}
          onMouseEnter={(e) => {
            e.currentTarget.style.backgroundColor = 'var(--hub-sidebar-hover)'
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.backgroundColor = 'transparent'
          }}
        >
          {t('sidebar.reset')}
        </button>
      </div>
    </aside>
  )
}
