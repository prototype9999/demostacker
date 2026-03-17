'use client'

import { useEffect, useState, useCallback } from 'react'
import { AppConfig, Topic, Video } from '@/lib/types'
import * as XLSX from 'xlsx'

function generateId() {
  return Math.random().toString(36).slice(2, 10)
}

export default function AdminPage() {
  const [config, setConfig] = useState<AppConfig>({ loop_video_url: '', topics: [] })
  const [loading, setLoading] = useState(true)
  const [saved, setSaved] = useState(false)
  const [expandedTopic, setExpandedTopic] = useState<string | null>(null)

  useEffect(() => {
    fetch('/config.json')
      .then((r) => r.json())
      .then((data) => { setConfig(data); setLoading(false) })
      .catch(() => setLoading(false))
  }, [])

  // Download config.json
  const downloadConfig = useCallback(() => {
    const blob = new Blob([JSON.stringify(config, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = 'config.json'
    a.click()
    URL.revokeObjectURL(url)
    setSaved(true)
    setTimeout(() => setSaved(false), 3000)
  }, [config])

  // Topic operations
  const addTopic = () => {
    const newTopic: Topic = { id: generateId(), name: 'New Topic', videos: [] }
    setConfig((c) => ({ ...c, topics: [...c.topics, newTopic] }))
    setExpandedTopic(newTopic.id)
  }

  const updateTopicName = (id: string, name: string) => {
    setConfig((c) => ({
      ...c,
      topics: c.topics.map((t) => (t.id === id ? { ...t, name } : t)),
    }))
  }

  const deleteTopic = (id: string) => {
    setConfig((c) => ({ ...c, topics: c.topics.filter((t) => t.id !== id) }))
  }

  const moveTopic = (id: string, dir: -1 | 1) => {
    setConfig((c) => {
      const topics = [...c.topics]
      const idx = topics.findIndex((t) => t.id === id)
      const newIdx = idx + dir
      if (newIdx < 0 || newIdx >= topics.length) return c
      ;[topics[idx], topics[newIdx]] = [topics[newIdx], topics[idx]]
      return { ...c, topics }
    })
  }

  // Video operations
  const addVideo = (topicId: string) => {
    const newVideo: Video = { id: generateId(), title: 'New Video', url: '' }
    setConfig((c) => ({
      ...c,
      topics: c.topics.map((t) =>
        t.id === topicId ? { ...t, videos: [...t.videos, newVideo] } : t
      ),
    }))
  }

  const updateVideo = (topicId: string, videoId: string, field: keyof Video, value: string) => {
    setConfig((c) => ({
      ...c,
      topics: c.topics.map((t) =>
        t.id === topicId
          ? {
              ...t,
              videos: t.videos.map((v) =>
                v.id === videoId ? { ...v, [field]: value } : v
              ),
            }
          : t
      ),
    }))
  }

  const deleteVideo = (topicId: string, videoId: string) => {
    setConfig((c) => ({
      ...c,
      topics: c.topics.map((t) =>
        t.id === topicId
          ? { ...t, videos: t.videos.filter((v) => v.id !== videoId) }
          : t
      ),
    }))
  }

  // Excel import
  const handleExcelUpload = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0]
      if (!file) return
      const reader = new FileReader()
      reader.onload = (evt) => {
        const wb = XLSX.read(evt.target?.result, { type: 'array' })
        const ws = wb.Sheets[wb.SheetNames[0]]
        const rows: Record<string, string>[] = XLSX.utils.sheet_to_json(ws)

        // Group by topic name
        const topicMap = new Map<string, Video[]>()
        for (const row of rows) {
          const topicName = String(row['Topic Name'] || '').trim()
          const videoTitle = String(row['Video Title'] || '').trim()
          const videoUrl = String(row['Video URL'] || '').trim()
          if (!topicName) continue
          if (!topicMap.has(topicName)) topicMap.set(topicName, [])
          if (videoUrl) {
            topicMap.get(topicName)!.push({
              id: generateId(),
              title: videoTitle || videoUrl,
              url: videoUrl,
            })
          }
        }

        setConfig((c) => {
          const existing = [...c.topics]
          topicMap.forEach((videos, name) => {
            const found = existing.find((t) => t.name === name)
            if (found) {
              found.videos = [...found.videos, ...videos]
            } else {
              existing.push({ id: generateId(), name, videos })
            }
          })
          return { ...c, topics: existing }
        })
      }
      reader.readAsArrayBuffer(file)
      e.target.value = ''
    },
    []
  )

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-950 text-white">
        Loading…
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gray-950 text-white font-sans">
      <div className="max-w-3xl mx-auto py-10 px-6">
        <div className="flex items-center justify-between mb-8">
          <div>
            <h1 className="text-2xl font-extrabold text-white">Demo Hub Admin</h1>
            <p className="text-white/40 text-sm mt-1">
              Edit topics and videos, then download the updated config.json
            </p>
          </div>
          <button
            onClick={downloadConfig}
            className="px-5 py-2.5 rounded-lg font-semibold text-sm transition-all"
            style={{ backgroundColor: '#C87530', color: '#fff' }}
          >
            {saved ? '✓ Downloaded!' : '⬇ Download config.json'}
          </button>
        </div>

        {/* Loop video URL */}
        <section className="mb-8 p-5 rounded-xl bg-white/5 border border-white/10">
          <h2 className="font-bold text-sm text-white/60 uppercase tracking-wider mb-3">
            Loop / Idle Video URL
          </h2>
          <input
            type="text"
            value={config.loop_video_url}
            onChange={(e) => setConfig((c) => ({ ...c, loop_video_url: e.target.value }))}
            placeholder="https://youtube.com/... or /videos/intro.mp4"
            className="w-full bg-white/10 border border-white/10 rounded-lg px-4 py-2.5 text-sm text-white placeholder-white/30 focus:outline-none focus:border-orange-500"
          />
        </section>

        {/* Excel import */}
        <section className="mb-8 p-5 rounded-xl bg-white/5 border border-white/10">
          <h2 className="font-bold text-sm text-white/60 uppercase tracking-wider mb-1">
            Bulk Import from Excel
          </h2>
          <p className="text-white/30 text-xs mb-3">
            Columns required: <code className="text-orange-400">Topic Name</code>,{' '}
            <code className="text-orange-400">Video Title</code>,{' '}
            <code className="text-orange-400">Video URL</code>
          </p>
          <label className="inline-block cursor-pointer px-4 py-2 rounded-lg text-sm font-medium border border-white/20 hover:bg-white/10 transition-colors">
            📂 Choose .xlsx file
            <input
              type="file"
              accept=".xlsx,.xls"
              className="hidden"
              onChange={handleExcelUpload}
            />
          </label>
        </section>

        {/* Topics list */}
        <section className="mb-6">
          <div className="flex items-center justify-between mb-3">
            <h2 className="font-bold text-sm text-white/60 uppercase tracking-wider">
              Topics ({config.topics.length})
            </h2>
            <button
              onClick={addTopic}
              className="px-3 py-1.5 rounded-lg text-sm font-medium border transition-colors"
              style={{ borderColor: '#C87530', color: '#C87530' }}
            >
              + Add Topic
            </button>
          </div>

          <div className="space-y-2">
            {config.topics.map((topic, idx) => (
              <div
                key={topic.id}
                className="rounded-xl border border-white/10 overflow-hidden"
                style={{ backgroundColor: 'rgba(255,255,255,0.03)' }}
              >
                {/* Topic header row */}
                <div className="flex items-center gap-3 px-4 py-3">
                  {/* Reorder */}
                  <div className="flex flex-col gap-0.5">
                    <button
                      onClick={() => moveTopic(topic.id, -1)}
                      disabled={idx === 0}
                      className="text-white/30 hover:text-white/70 disabled:opacity-20 text-xs leading-none"
                    >
                      ▲
                    </button>
                    <button
                      onClick={() => moveTopic(topic.id, 1)}
                      disabled={idx === config.topics.length - 1}
                      className="text-white/30 hover:text-white/70 disabled:opacity-20 text-xs leading-none"
                    >
                      ▼
                    </button>
                  </div>

                  {/* Name input */}
                  <input
                    type="text"
                    value={topic.name}
                    onChange={(e) => updateTopicName(topic.id, e.target.value)}
                    className="flex-1 bg-transparent border-b border-white/20 text-white font-semibold text-sm py-0.5 focus:outline-none focus:border-orange-500"
                  />

                  {/* Expand / Delete */}
                  <button
                    onClick={() => setExpandedTopic(expandedTopic === topic.id ? null : topic.id)}
                    className="text-white/40 hover:text-white text-xs px-2 py-1 rounded"
                  >
                    {expandedTopic === topic.id ? 'Hide' : `Videos (${topic.videos.length})`}
                  </button>
                  <button
                    onClick={() => deleteTopic(topic.id)}
                    className="text-red-500/60 hover:text-red-400 text-sm px-1"
                    title="Delete topic"
                  >
                    ✕
                  </button>
                </div>

                {/* Expanded video list */}
                {expandedTopic === topic.id && (
                  <div className="px-4 pb-4 border-t border-white/5">
                    <div className="space-y-2 mt-3">
                      {topic.videos.map((video) => (
                        <div key={video.id} className="flex items-center gap-2">
                          <input
                            type="text"
                            value={video.title}
                            onChange={(e) =>
                              updateVideo(topic.id, video.id, 'title', e.target.value)
                            }
                            placeholder="Title"
                            className="w-36 bg-white/5 border border-white/10 rounded px-2 py-1.5 text-xs text-white placeholder-white/20 focus:outline-none focus:border-orange-500"
                          />
                          <input
                            type="text"
                            value={video.url}
                            onChange={(e) =>
                              updateVideo(topic.id, video.id, 'url', e.target.value)
                            }
                            placeholder="URL or /videos/file.mp4"
                            className="flex-1 bg-white/5 border border-white/10 rounded px-2 py-1.5 text-xs text-white placeholder-white/20 focus:outline-none focus:border-orange-500"
                          />
                          <button
                            onClick={() => deleteVideo(topic.id, video.id)}
                            className="text-red-500/60 hover:text-red-400 text-sm px-1"
                          >
                            ✕
                          </button>
                        </div>
                      ))}
                    </div>
                    <button
                      onClick={() => addVideo(topic.id)}
                      className="mt-3 text-xs text-orange-400/70 hover:text-orange-400 transition-colors"
                    >
                      + Add video
                    </button>
                  </div>
                )}
              </div>
            ))}

            {config.topics.length === 0 && (
              <p className="text-white/20 text-sm text-center py-8">
                No topics yet — add one above or import from Excel.
              </p>
            )}
          </div>
        </section>

        {/* Instructions */}
        <section className="p-5 rounded-xl bg-white/3 border border-white/5 text-white/30 text-xs leading-relaxed">
          <p className="font-semibold text-white/40 mb-2">How to update the hub:</p>
          <ol className="list-decimal list-inside space-y-1">
            <li>Edit topics and videos above</li>
            <li>Click <strong className="text-white/50">Download config.json</strong></li>
            <li>Replace the <code>config.json</code> in your <code>public/</code> folder (or USB stick root)</li>
            <li>Reload the hub page</li>
          </ol>
          <p className="mt-3">For offline USB: put <code>.mp4</code> files in the <code>videos/</code> folder and set URLs to <code>/videos/filename.mp4</code></p>
        </section>
      </div>
    </div>
  )
}
