'use client'

import { useEffect, useState, useCallback } from 'react'
import { AppConfig, Topic, Video, Shape, ToolType } from '@/lib/types'
import { detectContentType } from '@/lib/content-type'
import { migrateConfig } from '@/lib/config-service'
import TopicSidebar from '@/components/TopicSidebar'
import ContentViewer from '@/components/ContentViewer'
import AnnotationCanvas from '@/components/AnnotationCanvas'
import AnnotationToolbar from '@/components/AnnotationToolbar'

const DEFAULT_TOOL: ToolType = 'pen'
const DEFAULT_COLOR = '#EF4444'
const DEFAULT_STROKE = 2

export default function HubPage() {
  const [config, setConfig] = useState<AppConfig | null>(null)
  const [activeTopic, setActiveTopic] = useState<Topic | null>(null)
  const [activeVideo, setActiveVideo] = useState<Video | null>(null)
  const [playing, setPlaying] = useState(false)
  const [isLooping, setIsLooping] = useState(false)
  const [isPaused, setIsPaused] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Annotation state
  const [shapes, setShapes] = useState<Shape[]>([])
  const [tool, setTool] = useState<ToolType>(DEFAULT_TOOL)
  const [color, setColor] = useState(DEFAULT_COLOR)
  const [strokeWidth, setStrokeWidth] = useState(DEFAULT_STROKE)

  // Load config — always fetch config.json, then override with localStorage if present
  useEffect(() => {
    fetch('/config.json')
      .then((r) => {
        if (!r.ok) throw new Error('Failed to load config.json')
        return r.json()
      })
      .then((fallback: unknown) => {
        // localStorage (saved from admin) takes priority if it has valid data
        try {
          const stored = localStorage.getItem('demohub_config')
          if (stored) {
            const parsed = JSON.parse(stored)
            applyConfig(migrateConfig(parsed))
            return
          }
        } catch {}
        applyConfig(migrateConfig(fallback))
      })
      .catch((e) => setError(e.message))

    function applyConfig(data: AppConfig) {
      setConfig(data)
      const activeEvent =
        data.events.find((e) => e.id === data.activeEventId) ?? data.events[0]
      if (activeEvent && activeEvent.topics.length > 0) {
        const first = activeEvent.topics[0]
        setActiveTopic(first)
        if (first.videos.length > 0) setActiveVideo(first.videos[0])
      }
    }
  }, [])

  // Derive active event's topics and loop URL
  const activeEvent = config
    ? (config.events.find((e) => e.id === config.activeEventId) ?? config.events[0])
    : null
  const topics = activeEvent?.topics ?? []
  const loopUrl = activeEvent?.loop_video_url ?? ''

  const selectTopic = useCallback((topic: Topic) => {
    setActiveTopic(topic)
    setIsLooping(false)
    if (topic.videos.length > 0) {
      setActiveVideo(topic.videos[0])
      setPlaying(true)
      setIsPaused(false)
      setShapes([])
    }
  }, [])

  const selectVideo = useCallback((video: Video) => {
    setActiveVideo(video)
    setPlaying(true)
    setIsPaused(false)
    setShapes([])
  }, [])

  const handleToggleLoop = useCallback(() => {
    if (!activeVideo) return
    setIsLooping((l) => !l)
    setPlaying(true)
    setIsPaused(false)
  }, [activeVideo])

  const handleReset = useCallback(() => {
    setIsLooping(false)
    setActiveTopic(null)
    setActiveVideo(loopUrl ? { id: 'loop', title: 'Loop Video', url: loopUrl } : null)
    setPlaying(!!loopUrl)
    setIsPaused(false)
    setShapes([])
  }, [loopUrl])

  const handlePause = useCallback(() => {
    setIsPaused(true)
    setPlaying(false)
  }, [])

  const handlePlay = useCallback(() => {
    setIsPaused(false)
    setPlaying(true)
  }, [])

  const handleEnded = useCallback(() => {
    if (!isLooping) setPlaying(false)
  }, [isLooping])

  const handleAnnotate = useCallback(() => {
    if (isPaused) {
      setIsPaused(false)
      setPlaying(true)
    } else {
      setIsPaused(true)
      setPlaying(false)
    }
  }, [isPaused])

  const handleUndo = useCallback(() => {
    setShapes((s) => s.slice(0, -1))
  }, [])

  if (error) {
    return (
      <div className="flex h-full items-center justify-center" style={{ background: 'var(--bg)', color: 'var(--text)' }}>
        <div className="text-center">
          <p className="text-red-400 font-semibold mb-2">Failed to load config</p>
          <p className="text-sm" style={{ color: 'var(--text-muted)' }}>{error}</p>
          <p className="text-xs mt-4" style={{ color: 'var(--text-dim)' }}>Ensure config.json exists in the public folder.</p>
        </div>
      </div>
    )
  }

  if (!config) {
    return (
      <div className="flex h-full items-center justify-center" style={{ background: 'var(--bg)' }}>
        <div className="text-sm animate-pulse" style={{ color: 'var(--text-dim)' }}>Loading Demo Hub…</div>
      </div>
    )
  }

  return (
    <div className="flex h-full" style={{ background: 'var(--bg)' }}>
      {/* Main video area */}
      <div className="flex-1 flex flex-col relative overflow-hidden">
        {/* Video + canvas container */}
        <div className="flex-1 relative">
          {activeVideo ? (
            <>
              {(() => {
                const isVideoContent = detectContentType(activeVideo.url, activeVideo.content_type) === 'video'
                return (
                  <>
                    <ContentViewer
                      item={activeVideo}
                      playing={playing}
                      loop={isLooping}
                      onPause={handlePause}
                      onPlay={handlePlay}
                      onEnded={handleEnded}
                    />
                    {/* Blocks YouTube iframe from stealing pointer events during annotation mode */}
                    {isVideoContent && isPaused && <div className="absolute inset-0 z-10" />}
                    {isVideoContent && (
                      <AnnotationCanvas
                        active={isPaused}
                        tool={tool}
                        color={color}
                        strokeWidth={strokeWidth}
                        shapes={shapes}
                        onShapesChange={setShapes}
                      />
                    )}
                    {/* Paused badge */}
                    {isVideoContent && isPaused && (
                      <div
                        className="absolute top-3 left-3 z-30 px-3 py-1.5 rounded-full text-xs font-semibold text-white"
                        style={{ backgroundColor: '#C87530' }}
                      >
                        ⏸ PAUSED — Draw freely
                      </div>
                    )}
                  </>
                )
              })()}
            </>
          ) : (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-4">
              <div className="text-6xl" style={{ color: 'var(--text-dim)' }}>▶</div>
              <p className="text-sm" style={{ color: 'var(--text-dim)' }}>Select a topic to begin</p>
            </div>
          )}
        </div>

        {/* Annotation toolbar — shown when paused on a video */}
        {isPaused && activeVideo && detectContentType(activeVideo.url, activeVideo.content_type) === 'video' && (
          <div className="flex justify-center py-3 px-4" style={{ backgroundColor: 'var(--hub-bg)' }}>
            <AnnotationToolbar
              tool={tool}
              color={color}
              strokeWidth={strokeWidth}
              shapes={shapes}
              onTool={setTool}
              onColor={setColor}
              onStroke={setStrokeWidth}
              onClear={() => setShapes([])}
              onUndo={handleUndo}
            />
          </div>
        )}

        {/* Video title bar */}
        {activeVideo && (
          <div
            className="px-4 py-2 text-sm font-medium truncate"
            style={{ backgroundColor: 'var(--hub-bg)', borderTop: '1px solid var(--hub-sidebar-border)', color: 'var(--text-muted)' }}
          >
            {activeTopic && (
              <span className="mr-2" style={{ color: 'var(--text-dim)' }}>{activeTopic.name} /</span>
            )}
            {activeVideo.title}
          </div>
        )}
      </div>

      {/* Right sidebar */}
      <TopicSidebar
        topics={topics}
        activeTopic={activeTopic}
        activeVideo={activeVideo}
        isLooping={isLooping}
        isPaused={isPaused}
        isVideoContent={activeVideo ? detectContentType(activeVideo.url, activeVideo.content_type) === 'video' : true}
        onSelectTopic={selectTopic}
        onSelectVideo={selectVideo}
        onToggleLoop={handleToggleLoop}
        onAnnotate={handleAnnotate}
        onReset={handleReset}
      />
    </div>
  )
}
