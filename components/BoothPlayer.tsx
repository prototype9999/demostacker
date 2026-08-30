'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Topic, Video, Shape, ToolType } from '@/lib/types'
import { detectContentType } from '@/lib/content-type'
import TopicSidebar from '@/components/TopicSidebar'
import BoothKioskButton from '@/components/BoothKioskButton'
import ContentViewer from '@/components/ContentViewer'
import AnnotationCanvas from '@/components/AnnotationCanvas'
import AnnotationToolbar from '@/components/AnnotationToolbar'

const DEFAULT_TOOL: ToolType = 'pen'
const DEFAULT_COLOR = '#EF4444'
const DEFAULT_STROKE = 2

/**
 * The booth content player, extracted from /hub so booth-mode hubs, the public
 * booth share and the editor preview all present content the same way: the
 * full-stage ContentViewer with live annotation on top, the collapsible topic
 * rail on the right (loop / annotate / reset), and unattended-start behavior —
 * the first item auto-plays muted (the only autoplay browsers allow) and
 * unmutes on the first real tap.
 */
export default function BoothPlayer({
  topics,
  onItemView,
  showKioskButton = true,
  autoStart = true,
  resetNonce,
}: {
  topics: Topic[]
  /** Fired when a viewer opens a topic or item (share analytics). */
  onItemView?: (item: Video, topic: Topic | null) => void
  /** Overlay the kiosk-fullscreen toggle (internal surfaces only). */
  showKioskButton?: boolean
  /** Select and play the first item on mount (booth attract behavior). */
  autoStart?: boolean
  /** Bump to return the player to its start state (shell idle reset). */
  resetNonce?: number
}) {
  const { t } = useTranslation()
  const [activeTopic, setActiveTopic] = useState<Topic | null>(null)
  const [activeVideo, setActiveVideo] = useState<Video | null>(null)
  const [playing, setPlaying] = useState(false)
  // The booth starts unattended: auto-play the first item muted (the only
  // autoplay browsers allow) and unmute on the first real interaction.
  const [muted, setMuted] = useState(true)
  const [isLooping, setIsLooping] = useState(false)
  const [loopQueue, setLoopQueue] = useState<Video[]>([])
  const [isPaused, setIsPaused] = useState(false)
  const [annotating, setAnnotating] = useState(false)
  const [sidebarOpen, setSidebarOpen] = useState(true)

  // Annotation state
  const [shapes, setShapes] = useState<Shape[]>([])
  const [tool, setTool] = useState<ToolType>(DEFAULT_TOOL)
  const [color, setColor] = useState(DEFAULT_COLOR)
  const [strokeWidth, setStrokeWidth] = useState(DEFAULT_STROKE)

  const startFresh = useCallback(() => {
    setIsLooping(false)
    setLoopQueue([])
    setAnnotating(false)
    setIsPaused(false)
    setShapes([])
    const first = topics[0] ?? null
    if (autoStart && first && first.videos.length > 0) {
      setActiveTopic(first)
      setActiveVideo(first.videos[0])
      setMuted(true)
      // Start producing right away (muted) — a booth has no one to press play.
      setPlaying(true)
    } else {
      setActiveTopic(null)
      setActiveVideo(null)
      setPlaying(false)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [topics, autoStart])

  // Initial start + shell-driven idle reset. `topics` identity changes only
  // when the surrounding surface swaps stacks, which is a fresh start too.
  useEffect(() => {
    startFresh()
  }, [startFresh, resetNonce])

  const selectTopic = useCallback(
    (topic: Topic) => {
      setActiveTopic(topic)
      setIsLooping(false)
      setLoopQueue([])
      setAnnotating(false)
      setMuted(false) // a real tap — sound is allowed from here on
      if (topic.videos.length > 0) {
        setActiveVideo(topic.videos[0])
        setPlaying(true)
        setIsPaused(false)
        setShapes([])
        onItemView?.(topic.videos[0], topic)
      }
    },
    [onItemView],
  )

  const selectVideo = useCallback(
    (video: Video) => {
      setActiveVideo(video)
      setIsLooping(false)
      setLoopQueue([])
      setAnnotating(false)
      setMuted(false)
      setPlaying(true)
      setIsPaused(false)
      setShapes([])
      onItemView?.(video, activeTopic)
    },
    [onItemView, activeTopic],
  )

  const handleToggleLoop = useCallback(() => {
    if (isLooping) {
      setIsLooping(false)
      return
    }
    const marked = activeTopic?.videos.filter((v) => v.loop) ?? []
    if (marked.length > 0) {
      setLoopQueue(marked)
      setActiveVideo(marked[0])
      setShapes([])
    } else {
      if (!activeVideo) return
      setLoopQueue([])
    }
    setIsLooping(true)
    setAnnotating(false)
    setMuted(false) // toggled by the presenter — keep the pre-existing audible behaviour
    setPlaying(true)
    setIsPaused(false)
  }, [isLooping, activeTopic, activeVideo])

  const handleReset = useCallback(() => {
    setIsLooping(false)
    setLoopQueue([])
    setAnnotating(false)
    setActiveTopic(null)
    setActiveVideo(null)
    setPlaying(false)
    setIsPaused(false)
    setShapes([])
  }, [])

  const handlePause = useCallback(() => {
    setIsPaused(true)
    setPlaying(false)
  }, [])

  const handlePlay = useCallback(() => {
    setIsPaused(false)
    setPlaying(true)
  }, [])

  const handleEnded = useCallback(() => {
    if (!isLooping) {
      setPlaying(false)
      return
    }
    if (loopQueue.length > 1) {
      setActiveVideo((cur) => {
        const i = cur ? loopQueue.findIndex((v) => v.id === cur.id) : -1
        return loopQueue[(i + 1) % loopQueue.length]
      })
      setPlaying(true)
    }
    // single-video loop is handled natively via the loop prop
  }, [isLooping, loopQueue])

  const handleAnnotate = useCallback(() => {
    const isVid = activeVideo &&
      detectContentType(activeVideo.url, activeVideo.content_type) === 'video'
    if (annotating) {
      setAnnotating(false)
      if (isVid) { setIsPaused(false); setPlaying(true) }
    } else {
      setAnnotating(true)
      if (isVid) { setIsPaused(true); setPlaying(false) }
    }
  }, [annotating, activeVideo])

  const handleUndo = useCallback(() => {
    setShapes((s) => s.slice(0, -1))
  }, [])

  return (
    <div className="flex h-full overflow-hidden" style={{ background: 'var(--bg)' }}>
      {/* Main content area */}
      <div className="flex-1 flex flex-col relative overflow-hidden">
        <div className="flex-1 relative">
          {activeVideo ? (
            <>
              <ContentViewer
                item={activeVideo}
                playing={playing}
                loop={isLooping && loopQueue.length <= 1}
                muted={muted}
                onPause={handlePause}
                onPlay={handlePlay}
                onEnded={handleEnded}
              />
              {annotating && <div className="absolute inset-0 z-10" />}
              <AnnotationCanvas
                active={annotating}
                tool={tool}
                color={color}
                strokeWidth={strokeWidth}
                shapes={shapes}
                onShapesChange={setShapes}
              />
              {annotating && (
                <div
                  className="absolute top-3 left-3 z-30 px-3 py-1.5 rounded-full text-xs font-semibold"
                  style={{ backgroundColor: '#FA7A05', color: '#000' }}
                >
                  {detectContentType(activeVideo.url, activeVideo.content_type) === 'video'
                    ? t('hub.pausedDraw')
                    : t('hub.annotatingDraw')}
                </div>
              )}
            </>
          ) : (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-4">
              <div className="text-6xl" style={{ color: 'var(--text-dim)' }}>▶</div>
              <p className="text-sm" style={{ color: 'var(--text-dim)' }}>{t('hub.selectTopic')}</p>
            </div>
          )}

          {/* Booth fullscreen — hide the app chrome for a clean kiosk display */}
          {showKioskButton && <BoothKioskButton className="absolute top-3 right-3 z-40" />}

          {/* Sidebar toggle — a tall, vertically-centered collapse handle */}
          <button
            onClick={() => setSidebarOpen((v) => !v)}
            title={sidebarOpen ? t('hub.hideMenu') : t('hub.showMenu')}
            aria-label={sidebarOpen ? t('hub.hideMenu') : t('hub.showMenu')}
            className="absolute top-1/2 -translate-y-1/2 right-0 z-40 w-7 h-[72px] rounded-l-xl flex items-center justify-center transition-all duration-150 focus:outline-none"
            style={{
              backgroundColor: 'var(--hub-sidebar-bg)',
              color: '#FA7A05',
              borderLeft: '3px solid #FA7A05',
              boxShadow: '-2px 0 10px rgba(0,0,0,0.25)',
            }}
            onMouseEnter={(e) => { e.currentTarget.style.backgroundColor = '#FA7A05'; e.currentTarget.style.color = '#fff' }}
            onMouseLeave={(e) => { e.currentTarget.style.backgroundColor = 'var(--hub-sidebar-bg)'; e.currentTarget.style.color = '#FA7A05' }}
          >
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <path d={sidebarOpen ? 'm9 6 6 6-6 6' : 'm15 6-6 6 6 6'} />
            </svg>
          </button>
        </div>

        {annotating && activeVideo && (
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
              onStop={handleAnnotate}
            />
          </div>
        )}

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

      {/* Right sidebar — collapsible */}
      {sidebarOpen && (
        <TopicSidebar
          topics={topics}
          activeTopic={activeTopic}
          activeVideo={activeVideo}
          isLooping={isLooping}
          annotating={annotating}
          onSelectTopic={selectTopic}
          onSelectVideo={selectVideo}
          onToggleLoop={handleToggleLoop}
          onAnnotate={handleAnnotate}
          onReset={handleReset}
        />
      )}
    </div>
  )
}
