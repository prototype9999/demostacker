'use client'

import { useEffect, useState, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import { useTranslation } from 'react-i18next'
import type { User } from '@supabase/supabase-js'
import { AppConfig, Topic, Video, Shape, ToolType } from '@/lib/types'
import { detectContentType } from '@/lib/content-type'
import { loadConfig, saveConfig } from '@/lib/config-service'
import { supabase } from '@/lib/supabase'
import TopicSidebar from '@/components/TopicSidebar'
import ContentViewer from '@/components/ContentViewer'
import AnnotationCanvas from '@/components/AnnotationCanvas'
import AnnotationToolbar from '@/components/AnnotationToolbar'
import TilesView from '@/components/TilesView'
import { useViewMode } from '@/lib/view-mode-context'

const DEFAULT_TOOL: ToolType = 'pen'
const DEFAULT_COLOR = '#EF4444'
const DEFAULT_STROKE = 2

export default function HubPage() {
  const router = useRouter()
  const { t } = useTranslation()
  const [authLoading, setAuthLoading] = useState(true)
  const [user, setUser] = useState<User | null>(null)
  const [config, setConfig] = useState<AppConfig | null>(null)
  const [activeTopic, setActiveTopic] = useState<Topic | null>(null)
  const [activeVideo, setActiveVideo] = useState<Video | null>(null)
  const [playing, setPlaying] = useState(false)
  const [isLooping, setIsLooping] = useState(false)
  const [isPaused, setIsPaused] = useState(false)
  const [annotating, setAnnotating] = useState(false)
  const [sidebarOpen, setSidebarOpen] = useState(true)
  const { viewMode, setBackToTilesHandler } = useViewMode()

  // Annotation state
  const [shapes, setShapes] = useState<Shape[]>([])
  const [tool, setTool] = useState<ToolType>(DEFAULT_TOOL)
  const [color, setColor] = useState(DEFAULT_COLOR)
  const [strokeWidth, setStrokeWidth] = useState(DEFAULT_STROKE)

  // Auth gate — mirrors admin page pattern
  useEffect(() => {
    if (!supabase) {
      // Supabase not configured — allow unrestricted access
      setAuthLoading(false)
      return
    }
    supabase.auth.getUser().then(({ data: { user } }) => {
      if (!user) {
        router.push('/login?redirect=/hub')
      } else {
        setUser(user)
        setAuthLoading(false)
      }
    })
  }, [router])

  // Load config once auth is confirmed
  useEffect(() => {
    if (authLoading) return
    loadConfig(supabase, user).then((data) => {
      setConfig(data)
      const activeEvent =
        data.events.find((e) => e.id === data.activeEventId) ?? data.events[0]
      if (activeEvent && activeEvent.topics.length > 0) {
        const first = activeEvent.topics[0]
        setActiveTopic(first)
        if (first.videos.length > 0) setActiveVideo(first.videos[0])
      }
    })
  }, [authLoading, user])

  // Derive active event's topics and loop URL
  const activeEvent = config
    ? (config.events.find((e) => e.id === config.activeEventId) ?? config.events[0])
    : null
  const topics = activeEvent?.topics ?? []
  const loopUrl = activeEvent?.loop_video_url ?? ''

  const selectTopic = useCallback((topic: Topic) => {
    setActiveTopic(topic)
    setIsLooping(false)
    setAnnotating(false)
    if (topic.videos.length > 0) {
      setActiveVideo(topic.videos[0])
      setPlaying(true)
      setIsPaused(false)
      setShapes([])
    }
  }, [])

  const selectVideo = useCallback((video: Video) => {
    setActiveVideo(video)
    setAnnotating(false)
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
    setAnnotating(false)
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

  const handleFavoritesChange = useCallback(async (videoIds: string[]) => {
    if (!config || !activeEvent) return
    const updatedConfig: AppConfig = {
      ...config,
      events: config.events.map((e) =>
        e.id === activeEvent.id ? { ...e, tile_favorites: videoIds } : e
      ),
    }
    setConfig(updatedConfig)
    await saveConfig(supabase, user, updatedConfig)
  }, [config, activeEvent, user])

  // Register "Back to Tiles" handler in TabBar when a tile is expanded
  useEffect(() => {
    if (viewMode === 'tiles' && activeVideo) {
      setBackToTilesHandler(() => {
        setActiveVideo(null)
        setActiveTopic(null)
        setPlaying(false)
        setShapes([])
      })
    } else {
      setBackToTilesHandler(null)
    }
  }, [viewMode, activeVideo, setBackToTilesHandler])

  if (authLoading) {
    return (
      <div className="flex h-full items-center justify-center" style={{ background: 'var(--bg)' }}>
        <div className="text-sm animate-pulse" style={{ color: 'var(--text-dim)' }}>{t('common.checkingAuth')}</div>
      </div>
    )
  }

  if (!config) {
    return (
      <div className="flex h-full items-center justify-center" style={{ background: 'var(--bg)' }}>
        <div className="text-sm animate-pulse" style={{ color: 'var(--text-dim)' }}>{t('hub.loadingApp')}</div>
      </div>
    )
  }

  return (
    <div className="flex h-full overflow-hidden" style={{ background: 'var(--bg)' }}>
      {/* Main content area */}
      <div className="flex-1 flex flex-col relative overflow-hidden">

        {/* Tiles view — full-width grid, no sidebar */}
        {viewMode === 'tiles' && !activeVideo && (
          <div className="flex-1 overflow-hidden">
            <TilesView
              key={activeEvent?.id}
              topics={topics}
              initialFavorites={activeEvent?.tile_favorites ?? []}
              onFavoritesChange={handleFavoritesChange}
              onSelect={(topic, video) => { selectTopic(topic); selectVideo(video) }}
            />
          </div>
        )}

        {/* Tiles view — content fullscreen */}
        {viewMode === 'tiles' && activeVideo && (
          <>
            <div className="flex-1 relative">
              <ContentViewer
                item={activeVideo}
                playing={playing}
                loop={isLooping}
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
            <div
              className="px-4 py-2 text-sm font-medium truncate"
              style={{ backgroundColor: 'var(--hub-bg)', borderTop: '1px solid var(--hub-sidebar-border)', color: 'var(--text-muted)' }}
            >
              {activeTopic && (
                <span className="mr-2" style={{ color: 'var(--text-dim)' }}>{activeTopic.name} /</span>
              )}
              {activeVideo.title}
            </div>
          </>
        )}

        {/* Menu view */}
        {viewMode === 'menu' && (
          <>
            <div className="flex-1 relative">
              {activeVideo ? (
                <>
                  <ContentViewer
                    item={activeVideo}
                    playing={playing}
                    loop={isLooping}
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
          </>
        )}
      </div>

      {/* Right sidebar — only in menu mode, collapsible */}
      {viewMode === 'menu' && sidebarOpen && (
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
