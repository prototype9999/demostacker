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
  const [saveStatus, setSaveStatus] = useState<'idle' | 'saved' | 'downloaded'>('idle')
  const [bundleStatus, setBundleStatus] = useState<'idle' | 'loading' | 'done' | 'error'>('idle')
  const [expandedTopic, setExpandedTopic] = useState<string | null>(null)
  const [offlineMode, setOfflineMode] = useState(false)

  useEffect(() => {
    const offline = localStorage.getItem('demohub_offline_mode') === 'true'
    setOfflineMode(offline)

    try {
      const stored = localStorage.getItem('demohub_config')
      if (stored) {
        setConfig(JSON.parse(stored))
        setLoading(false)
        return
      }
    } catch {}

    fetch('/config.json')
      .then((r) => r.json())
      .then((data) => { setConfig(data); setLoading(false) })
      .catch(() => setLoading(false))
  }, [])

  const toggleOfflineMode = useCallback(() => {
    setOfflineMode((prev) => {
      const next = !prev
      localStorage.setItem('demohub_offline_mode', String(next))
      return next
    })
  }, [])

  const saveToApp = useCallback(() => {
    localStorage.setItem('demohub_config', JSON.stringify(config))
    setSaveStatus('saved')
    setTimeout(() => setSaveStatus('idle'), 3000)
  }, [config])

  const downloadConfig = useCallback(() => {
    const blob = new Blob([JSON.stringify(config, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = 'config.json'
    a.click()
    URL.revokeObjectURL(url)
    setSaveStatus('downloaded')
    setTimeout(() => setSaveStatus('idle'), 3000)
  }, [config])

  const downloadUsbBundle = useCallback(async () => {
    setBundleStatus('loading')
    try {
      const JSZip = (await import('jszip')).default

      const res = await fetch('/usb-bundle.zip')
      if (!res.ok) {
        setBundleStatus('error')
        setTimeout(() => setBundleStatus('idle'), 6000)
        return
      }

      const arrayBuffer = await res.arrayBuffer()
      const zip = await JSZip.loadAsync(arrayBuffer)

      // Replace the baked-in config.json with the user's current configuration
      zip.file('demohub/config.json', JSON.stringify(config, null, 2))

      const blob = await zip.generateAsync({ type: 'blob', compression: 'DEFLATE', compressionOptions: { level: 6 } })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = 'demohub-offline-bundle.zip'
      a.click()
      URL.revokeObjectURL(url)

      setBundleStatus('done')
      setTimeout(() => setBundleStatus('idle'), 4000)
    } catch {
      setBundleStatus('error')
      setTimeout(() => setBundleStatus('idle'), 6000)
    }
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

  const bundleLabel =
    bundleStatus === 'loading' ? '⏳ Preparing bundle…' :
    bundleStatus === 'done'    ? '✓ Downloaded!' :
    bundleStatus === 'error'   ? '⚠ Bundle unavailable' :
    '⬇ Download USB Bundle'

  return (
    <div className="min-h-screen bg-gray-950 text-white font-sans">
      <div className="max-w-3xl mx-auto py-10 px-6">

        {/* Header */}
        <div className="flex items-start justify-between mb-8 gap-4">
          <div>
            <h1 className="text-2xl font-extrabold text-white">Demo Hub Admin</h1>
            <p className="text-white/40 text-sm mt-1">
              Manage topics and videos for the hub
            </p>
          </div>

          {/* Mode toggle + action buttons */}
          <div className="flex flex-col items-end gap-2">
            {/* Offline toggle */}
            <button
              onClick={toggleOfflineMode}
              className="flex items-center gap-2 text-sm px-3 py-1.5 rounded-lg border transition-all"
              style={{
                borderColor: offlineMode ? '#6b7280' : '#C87530',
                color: offlineMode ? '#9ca3af' : '#C87530',
                backgroundColor: 'transparent',
              }}
            >
              <span
                className="w-8 h-4 rounded-full relative flex items-center transition-colors"
                style={{ backgroundColor: offlineMode ? '#374151' : '#C87530' }}
              >
                <span
                  className="absolute w-3 h-3 rounded-full bg-white transition-all"
                  style={{ left: offlineMode ? '2px' : 'calc(100% - 14px)' }}
                />
              </span>
              {offlineMode ? '📴 Offline Mode' : '🌐 Online Mode'}
            </button>

            {/* Primary action */}
            {offlineMode ? (
              <div className="flex flex-col items-end gap-1">
                <button
                  onClick={downloadUsbBundle}
                  disabled={bundleStatus === 'loading'}
                  className="px-5 py-2.5 rounded-lg font-semibold text-sm transition-all disabled:opacity-60"
                  style={{ backgroundColor: bundleStatus === 'error' ? '#7f1d1d' : '#374151', color: '#fff' }}
                >
                  {bundleLabel}
                </button>
                <button
                  onClick={downloadConfig}
                  className="text-xs text-white/30 hover:text-white/60 transition-colors"
                >
                  {saveStatus === 'downloaded' ? '✓ Downloaded' : 'config.json only ↓'}
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <a
                  href="/"
                  target="_blank"
                  className="text-xs text-white/30 hover:text-white/60 transition-colors"
                >
                  View Hub ↗
                </a>
                <button
                  onClick={saveToApp}
                  className="px-5 py-2.5 rounded-lg font-semibold text-sm transition-all"
                  style={{ backgroundColor: '#C87530', color: '#fff' }}
                >
                  {saveStatus === 'saved' ? '✓ Saved to App!' : '💾 Save to App'}
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Offline mode banner */}
        {offlineMode && (
          <div className="mb-8 p-4 rounded-xl border border-gray-700 bg-gray-900">
            <p className="font-semibold text-gray-300 mb-2">📴 Offline / USB Mode</p>
            <p className="text-gray-400 text-sm mb-3">
              Configure your event above, then download a ready-to-run USB bundle with your setup pre-loaded.
            </p>
            <ol className="text-gray-400 text-sm list-decimal list-inside space-y-1 mb-4">
              <li>Add your topics and video list above</li>
              <li>Click <strong className="text-white">⬇ Download USB Bundle</strong> — your config is baked in</li>
              <li>Unzip the bundle and copy your <code className="text-orange-400">.mp4</code> files into <code className="text-orange-400">demohub/videos/</code></li>
              <li>Copy the folder to your USB stick and run <code className="text-orange-400">start-windows.bat</code> or <code className="text-orange-400">start-mac.sh</code></li>
            </ol>

            <button
              onClick={downloadUsbBundle}
              disabled={bundleStatus === 'loading'}
              className="px-4 py-2 rounded-lg font-semibold text-sm disabled:opacity-60 transition-all"
              style={{ backgroundColor: bundleStatus === 'error' ? '#7f1d1d' : '#374151', color: '#fff' }}
            >
              {bundleLabel}
            </button>

            {bundleStatus === 'error' && (
              <p className="mt-3 text-xs text-red-400">
                USB bundle not found. Run <code className="text-orange-400">npm run build:usb</code> locally and redeploy, then try again.
              </p>
            )}
          </div>
        )}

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

                  <input
                    type="text"
                    value={topic.name}
                    onChange={(e) => updateTopicName(topic.id, e.target.value)}
                    className="flex-1 bg-transparent border-b border-white/20 text-white font-semibold text-sm py-0.5 focus:outline-none focus:border-orange-500"
                  />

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

        {/* Bottom save reminder */}
        {!offlineMode && (
          <div className="p-4 rounded-xl bg-white/3 border border-white/5 flex items-center justify-between">
            <p className="text-white/30 text-sm">
              Changes are stored in this browser. Click <strong className="text-white/50">Save to App</strong> to apply them to the hub.
            </p>
            <button
              onClick={saveToApp}
              className="ml-4 px-4 py-2 rounded-lg font-semibold text-sm whitespace-nowrap transition-all"
              style={{ backgroundColor: '#C87530', color: '#fff' }}
            >
              {saveStatus === 'saved' ? '✓ Saved!' : '💾 Save to App'}
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
