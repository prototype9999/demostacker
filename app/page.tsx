'use client'

import { useEffect, useRef, useState, useCallback } from 'react'
import { AppConfig, Topic, Video, Shape, ToolType } from '@/lib/types'
import TopicSidebar from '@/components/TopicSidebar'
import VideoPlayer from '@/components/VideoPlayer'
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

  // 16:9 video box sizing
  const videoContainerRef = useRef<HTMLDivElement>(null)
  const [videoBox, setVideoBox] = useState({ width: 0, height: 0 })

  useEffect(() => {
    const el = videoContainerRef.current
    if (!el) return
    const update = () => {
      const { width, height } = el.getBoundingClientRect()
      const ar = 16 / 9
      if (width / height > ar) {
        setVideoBox({ width: Math.round(height * ar), height: Math.round(height) })
      } else {
        setVideoBox({ width: Math.round(width), height: Math.round(width / ar) })
      }
    }
    update()
    const ro = new ResizeObserver(update)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  // Annotation state
  const [shapes, setShapes] = useState<Shape[]>([])
  const [tool, setTool] = useState<ToolType>(DEFAULT_TOOL)
  const [color, setColor] = useState(DEFAULT_COLOR)
  const [strokeWidth, setStrokeWidth] = useState(DEFAULT_STROKE)

  // Load config
  useEffect(() => {
    fetch('/config.json')
      .then((r) => {
        if (!r.ok) throw new Error('Failed to load config.json')
        return r.json()
      })
      .then((data: AppConfig) => {
        setConfig(data)
        // Auto-select first topic
        if (data.topics.length > 0) {
          const first = data.topics[0]
          setActiveTopic(first)
          if (first.videos.length > 0) setActiveVideo(first.videos[0])
        }
      })
      .catch((e) => setError(e.message))
  }, [])

  const selectTopic = useCallback(
    (topic: Topic) => {
      setActiveTopic(topic)
      setIsLooping(false)
      if (topic.videos.length > 0) {
        setActiveVideo(topic.videos[0])
        setPlaying(true)
        setIsPaused(false)
        setShapes([]) // Clear annotations when switching topic
      }
    },
    []
  )

  const handleToggleLoop = useCallback(() => {
    if (!activeVideo) return
    setIsLooping((l) => !l)
    setPlaying(true)
    setIsPaused(false)
  }, [activeVideo])

  const handleReset = useCallback(() => {
    if (!config) return
    const loopUrl = config.loop_video_url
    setIsLooping(false)
    setActiveTopic(null)
    setActiveVideo(loopUrl ? { id: 'loop', title: 'Loop Video', url: loopUrl } : null)
    setPlaying(!!loopUrl)
    setIsPaused(false)
    setShapes([])
  }, [config])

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

  const handleUndo = useCallback(() => {
    setShapes((s) => s.slice(0, -1))
  }, [])

  if (error) {
    return (
      <div className="flex h-full items-center justify-center bg-black text-white">
        <div className="text-center">
          <p className="text-red-400 font-semibold mb-2">Failed to load config</p>
          <p className="text-white/50 text-sm">{error}</p>
          <p className="text-white/30 text-xs mt-4">Ensure config.json exists in the public folder.</p>
        </div>
      </div>
    )
  }

  if (!config) {
    return (
      <div className="flex h-full items-center justify-center bg-black">
        <div className="text-white/40 text-sm animate-pulse">Loading Demo Hub…</div>
      </div>
    )
  }

  return (
    <div className="flex h-full bg-black">
      {/* Main video area */}
      <div className="flex-1 flex flex-col relative overflow-hidden">
        {/* Video + canvas container — outer flex centers the 16:9 box */}
        <div ref={videoContainerRef} className="flex-1 flex items-center justify-center overflow-hidden">
          {videoBox.width > 0 && (
            <div className="relative" style={{ width: videoBox.width, height: videoBox.height }}>
              {activeVideo ? (
                <>
                  <VideoPlayer
                    src={activeVideo.url}
                    playing={playing}
                    loop={isLooping}
                    onPause={handlePause}
                    onPlay={handlePlay}
                    onEnded={handleEnded}
                  />
                  {/* Blocks YouTube iframe from stealing pointer events during annotation mode */}
                  {isPaused && <div className="absolute inset-0 z-10" />}
                  <AnnotationCanvas
                    active={isPaused}
                    tool={tool}
                    color={color}
                    strokeWidth={strokeWidth}
                    shapes={shapes}
                    onShapesChange={setShapes}
                  />
                  {/* Paused badge anchored to the video box */}
                  {isPaused && (
                    <div
                      className="absolute top-3 left-3 z-30 px-3 py-1.5 rounded-full text-xs font-semibold text-white"
                      style={{ backgroundColor: '#C87530' }}
                    >
                      ⏸ PAUSED — Draw freely
                    </div>
                  )}
                </>
              ) : (
                <div className="w-full h-full flex flex-col items-center justify-center gap-4">
                  <div className="text-white/20 text-6xl">▶</div>
                  <p className="text-white/30 text-sm">Select a topic to begin</p>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Annotation toolbar — shown when paused */}
        {isPaused && activeVideo && (
          <div className="flex justify-center py-3 px-4" style={{ backgroundColor: '#0d0600' }}>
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
            className="px-4 py-2 text-sm text-white/60 font-medium truncate"
            style={{ backgroundColor: '#0d0600', borderTop: '1px solid #1a0900' }}
          >
            {activeTopic && (
              <span className="text-white/30 mr-2">{activeTopic.name} /</span>
            )}
            {activeVideo.title}
          </div>
        )}
      </div>

      {/* Right sidebar */}
      <TopicSidebar
        topics={config.topics}
        activeTopic={activeTopic}
        activeVideo={activeVideo}
        isLooping={isLooping}
        onSelectTopic={selectTopic}
        onToggleLoop={handleToggleLoop}
        onReset={handleReset}
      />
    </div>
  )
}
