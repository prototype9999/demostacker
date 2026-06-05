'use client'

import { useEffect, useState, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import { useTranslation } from 'react-i18next'
import type { User } from '@supabase/supabase-js'
import { AppConfig, ContentType, DemoEvent, Topic, Video } from '@/lib/types'
import { supabase } from '@/lib/supabase'
import { loadConfig, saveConfig } from '@/lib/config-service'
import { listDemos, shareUrl } from '@/lib/studio/demo-service'
import type { DemoListItem } from '@/lib/studio/types'
import * as XLSX from 'xlsx'
import { buildOfflineHTML } from '@/lib/offline-html-template'

function generateId() {
  return Math.random().toString(36).slice(2, 10)
}

function getLocalFilename(url: string): string {
  return url.replace(/^\/?(?:videos|images|pdfs)\//, '')
}

export default function AdminPage() {
  const router = useRouter()
  const { t } = useTranslation()
  const [user, setUser] = useState<User | null>(null)
  const [authLoading, setAuthLoading] = useState(true)
  const [config, setConfig] = useState<AppConfig>({ events: [], activeEventId: '' })
  const [loading, setLoading] = useState(true)
  const [saveStatus, setSaveStatus] = useState<'idle' | 'saved' | 'downloaded'>('idle')
  const [bundleStatus, setBundleStatus] = useState<'idle' | 'loading' | 'done' | 'error'>('idle')
  const [expandedTopic, setExpandedTopic] = useState<string | null>(null)
  const [offlineMode, setOfflineMode] = useState(false)
  const [editingEventId, setEditingEventId] = useState<string>('')
  const [showNewEventInput, setShowNewEventInput] = useState(false)
  const [newEventName, setNewEventName] = useState('')
  // "Add from demos" picker
  const [publishedDemos, setPublishedDemos] = useState<DemoListItem[]>([])
  const [pickerTopicId, setPickerTopicId] = useState<string | null>(null)

  // Upload state: videoId → { progress, error, warning }
  const [uploadState, setUploadState] = useState<
    Record<string, { progress: number; error: string | null; warning: string | null }>
  >({})

  const setItemUpload = useCallback(
    (videoId: string, update: Partial<{ progress: number; error: string | null; warning: string | null }>) => {
      setUploadState((prev) => ({
        ...prev,
        [videoId]: { ...(prev[videoId] ?? { progress: 0, error: null, warning: null }), ...update },
      }))
    },
    [],
  )

  const clearItemUpload = useCallback((videoId: string) => {
    setUploadState((prev) => {
      const next = { ...prev }
      delete next[videoId]
      return next
    })
  }, [])

  // Check auth on mount
  useEffect(() => {
    if (!supabase) {
      // Supabase not configured — allow admin access without auth
      setAuthLoading(false)
      return
    }
    supabase.auth.getUser().then(({ data: { user } }) => {
      if (!user) {
        router.push('/login?redirect=/studio/content')
      } else {
        setUser(user)
        setAuthLoading(false)
      }
    })
  }, [router])

  // Load config once auth is confirmed
  useEffect(() => {
    if (authLoading) return
    const offline = localStorage.getItem('demostacker_offline_mode') === 'true'
    setOfflineMode(offline)
    loadConfig(supabase, user).then((cfg) => {
      setConfig(cfg)
      setEditingEventId(cfg.activeEventId || cfg.events[0]?.id || '')
      setLoading(false)
    })
  }, [authLoading, user])

  // Load the user's published demos for the "Add from demos" picker.
  useEffect(() => {
    if (!supabase || !user) return
    listDemos(supabase, user)
      .then((all) => setPublishedDemos(all.filter((d) => d.status === 'published')))
      .catch(() => setPublishedDemos([]))
  }, [user])

  const handleSignOut = useCallback(async () => {
    if (supabase) await supabase.auth.signOut()
    router.push('/login')
  }, [router])

  // The event currently being edited
  const editingEvent = config.events.find((e) => e.id === editingEventId) ?? config.events[0]

  const selectEvent = (id: string) => {
    setEditingEventId(id)
    setConfig((c) => ({ ...c, activeEventId: id }))
    setExpandedTopic(null)
  }

  const addEvent = () => {
    if (!newEventName.trim()) return
    const newEvent: DemoEvent = {
      id: generateId(),
      name: newEventName.trim(),
      loop_video_url: '',
      topics: [],
    }
    setConfig((c) => ({ ...c, events: [...c.events, newEvent], activeEventId: newEvent.id }))
    setEditingEventId(newEvent.id)
    setNewEventName('')
    setShowNewEventInput(false)
  }

  const deleteEvent = (id: string) => {
    if (config.events.length <= 1) return
    setConfig((c) => {
      const events = c.events.filter((e) => e.id !== id)
      const activeEventId = id === c.activeEventId ? events[0].id : c.activeEventId
      return { events, activeEventId }
    })
    if (editingEventId === id) {
      const remaining = config.events.filter((e) => e.id !== id)
      setEditingEventId(remaining[0]?.id || '')
    }
  }

  const updateEventName = (id: string, name: string) => {
    setConfig((c) => ({
      ...c,
      events: c.events.map((e) => (e.id === id ? { ...e, name } : e)),
    }))
  }

  // Mutate only the editing event's data
  const updateEditingEvent = useCallback(
    (updater: (e: DemoEvent) => DemoEvent) => {
      setConfig((c) => ({
        ...c,
        events: c.events.map((e) => (e.id === editingEventId ? updater(e) : e)),
      }))
    },
    [editingEventId],
  )

  // Topic operations
  const addTopic = () => {
    const newTopic: Topic = { id: generateId(), name: 'New Topic', videos: [] }
    updateEditingEvent((e) => ({ ...e, topics: [...e.topics, newTopic] }))
    setExpandedTopic(newTopic.id)
  }

  const updateTopicName = (id: string, name: string) => {
    updateEditingEvent((e) => ({
      ...e,
      topics: e.topics.map((t) => (t.id === id ? { ...t, name } : t)),
    }))
  }

  const deleteTopic = (id: string) => {
    updateEditingEvent((e) => ({ ...e, topics: e.topics.filter((t) => t.id !== id) }))
  }

  const moveTopic = (id: string, dir: -1 | 1) => {
    updateEditingEvent((e) => {
      const topics = [...e.topics]
      const idx = topics.findIndex((t) => t.id === id)
      const newIdx = idx + dir
      if (newIdx < 0 || newIdx >= topics.length) return e
      ;[topics[idx], topics[newIdx]] = [topics[newIdx], topics[idx]]
      return { ...e, topics }
    })
  }

  // Video operations
  const addVideo = (topicId: string) => {
    const newVideo: Video = { id: generateId(), title: 'New Item', url: '' }
    updateEditingEvent((e) => ({
      ...e,
      topics: e.topics.map((t) =>
        t.id === topicId ? { ...t, videos: [...t.videos, newVideo] } : t,
      ),
    }))
  }

  // Add a published demo as an embedded content item.
  const addDemoItem = (topicId: string, demo: DemoListItem) => {
    const newVideo: Video = {
      id: generateId(),
      title: demo.title,
      url: shareUrl(demo.share_token),
      content_type: 'embed',
    }
    updateEditingEvent((e) => ({
      ...e,
      topics: e.topics.map((t) =>
        t.id === topicId ? { ...t, videos: [...t.videos, newVideo] } : t,
      ),
    }))
    setPickerTopicId(null)
  }

  const updateVideo = (topicId: string, videoId: string, field: keyof Video, value: string | ContentType | undefined) => {
    updateEditingEvent((e) => ({
      ...e,
      topics: e.topics.map((t) =>
        t.id === topicId
          ? { ...t, videos: t.videos.map((v) => (v.id === videoId ? { ...v, [field]: value } : v)) }
          : t,
      ),
    }))
  }

  const deleteVideo = (topicId: string, videoId: string) => {
    updateEditingEvent((e) => ({
      ...e,
      topics: e.topics.map((t) =>
        t.id === topicId ? { ...t, videos: t.videos.filter((v) => v.id !== videoId) } : t,
      ),
    }))
  }

  // Excel import (into the editing event)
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
          const contentTypeRaw = String(row['Content Type'] || '').trim().toLowerCase() as ContentType
          if (!topicName) continue
          if (!topicMap.has(topicName)) topicMap.set(topicName, [])
          if (videoUrl) {
            topicMap.get(topicName)!.push({
              id: generateId(),
              title: videoTitle || videoUrl,
              url: videoUrl,
              content_type: contentTypeRaw || undefined,
            })
          }
        }
        updateEditingEvent((ev) => {
          const existing = [...ev.topics]
          topicMap.forEach((videos, name) => {
            const found = existing.find((t) => t.name === name)
            if (found) {
              found.videos = [...found.videos, ...videos]
            } else {
              existing.push({ id: generateId(), name, videos })
            }
          })
          return { ...ev, topics: existing }
        })
      }
      reader.readAsArrayBuffer(file)
      e.target.value = ''
    },
    [updateEditingEvent],
  )

  const toggleOfflineMode = useCallback(() => {
    setOfflineMode((prev) => {
      const next = !prev
      localStorage.setItem('demostacker_offline_mode', String(next))
      return next
    })
  }, [])

  const saveToApp = useCallback(async () => {
    await saveConfig(supabase, user, config)
    setSaveStatus('saved')
    setTimeout(() => setSaveStatus('idle'), 3000)
  }, [config, user])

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

  const exportEvent = useCallback((event: DemoEvent) => {
    const payload = JSON.stringify({ version: 1, event }, null, 2)
    const blob = new Blob([payload], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `${event.name.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}-event.json`
    a.click()
    URL.revokeObjectURL(url)
  }, [])

  const handleEventImport = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = (evt) => {
      try {
        const parsed = JSON.parse(evt.target?.result as string)
        if (!parsed?.event?.name) return
        const src: DemoEvent = parsed.event
        const newEvent: DemoEvent = {
          id: generateId(),
          name: src.name,
          loop_video_url: src.loop_video_url || '',
          topics: (src.topics || []).map((t) => ({
            id: generateId(),
            name: t.name,
            videos: (t.videos || []).map((v) => ({
              id: generateId(),
              title: v.title,
              url: v.url,
              content_type: v.content_type,
            })),
          })),
        }
        setConfig((c) => ({ ...c, events: [...c.events, newEvent], activeEventId: newEvent.id }))
        setEditingEventId(newEvent.id)
      } catch {
        // invalid JSON — silently ignore
      }
    }
    reader.readAsText(file)
    e.target.value = ''
  }, [])

  const handleFileUpload = useCallback(
    async (topicId: string, video: Video, file: File) => {
      if (!supabase || !user) return

      const MB = 1024 * 1024
      const isLarge = file.size > 50 * MB
      setItemUpload(video.id, {
        progress: 0,
        warning: isLarge
          ? `File is ${(file.size / MB).toFixed(0)} MB — Supabase free tier limit is 50 MB`
          : null,
        error: null,
      })

      const sanitized = file.name
        .toLowerCase()
        .replace(/\s+/g, '-')
        .replace(/[^a-z0-9.\-]/g, '')
      const storagePath = `${user.id}/${video.id}-${sanitized}`

      const { data, error } = await supabase.storage.from('media').upload(storagePath, file, {
        upsert: true,
        // @ts-ignore — onUploadProgress exists in supabase-js v2 but may be missing from some type builds
        onUploadProgress: (p: { loaded: number; total: number }) => {
          setItemUpload(video.id, { progress: Math.round((p.loaded / p.total) * 100) })
        },
      })

      if (error) {
        const msg = error.message.toLowerCase().includes('bucket not found')
          ? 'Storage not set up — the "media" bucket is missing in Supabase. Contact your admin.'
          : `Upload failed: ${error.message}`
        setItemUpload(video.id, { error: msg, progress: 0 })
        return
      }

      const { data: { publicUrl } } = supabase.storage.from('media').getPublicUrl(data.path)
      updateVideo(topicId, video.id, 'url', publicUrl)
      clearItemUpload(video.id)
    },
    [supabase, user, updateVideo, setItemUpload, clearItemUpload],
  )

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

      // Update config inside the bundle
      zip.file('demostacker/config.json', JSON.stringify(config, null, 2))

      // Regenerate offline.html from current config so it matches
      const activeEvent =
        config.events.find((e) => e.id === config.activeEventId) ?? config.events[0]
      const topics = activeEvent?.topics ?? []
      const loopUrl = activeEvent?.loop_video_url ?? ''
      let logoSvg = ''
      try {
        const logoRes = await fetch('/strategy-logo.svg')
        if (logoRes.ok) logoSvg = await logoRes.text()
      } catch {}
      zip.file('offline.html', buildOfflineHTML(topics, loopUrl, logoSvg))

      const blob = await zip.generateAsync({ type: 'blob', compression: 'DEFLATE', compressionOptions: { level: 6 } })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = 'demostacker-offline-bundle.zip'
      document.body.appendChild(a)
      a.click()
      document.body.removeChild(a)
      setTimeout(() => URL.revokeObjectURL(url), 1000)
      setBundleStatus('done')
      setTimeout(() => setBundleStatus('idle'), 4000)
    } catch {
      setBundleStatus('error')
      setTimeout(() => setBundleStatus('idle'), 6000)
    }
  }, [config])

  const bundleLabel =
    bundleStatus === 'loading' ? t('admin.preparingBundle') :
    bundleStatus === 'done'    ? t('admin.downloaded') :
    bundleStatus === 'error'   ? t('admin.bundleUnavailable') :
    t('admin.downloadBundle')

  if (authLoading || loading) {
    return (
      <div className="min-h-screen flex items-center justify-center" style={{ background: 'var(--bg)' }}>
        <div style={{ color: 'var(--text-muted)' }}>{authLoading ? t('common.checkingAuth') : t('common.loading')}</div>
      </div>
    )
  }

  return (
    <div className="min-h-screen font-sans" style={{ background: 'var(--bg)', color: 'var(--text)' }}>
      <div className="max-w-3xl mx-auto py-10 px-6">

        {/* Header */}
        <div className="flex items-center justify-between mb-8 gap-4">
          <div>
            <h1 className="text-2xl font-extrabold">{t('admin.title')}</h1>
            <p className="text-sm mt-0.5" style={{ color: 'var(--text-muted)' }}>
              {t('admin.signedInAs')} <span className="font-medium">{user?.email}</span>
            </p>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {/* Online/Offline toggle */}
            <button
              onClick={toggleOfflineMode}
              className="flex items-center gap-2 text-sm px-3 py-1.5 rounded-lg border transition-all"
              style={{
                borderColor: offlineMode ? 'var(--border)' : '#6366F1',
                color: offlineMode ? 'var(--text-muted)' : '#6366F1',
                backgroundColor: 'transparent',
              }}
            >
              <span
                className="w-8 h-4 rounded-full relative flex items-center transition-colors"
                style={{ backgroundColor: offlineMode ? 'var(--surface-hover)' : '#6366F1' }}
              >
                <span
                  className="absolute w-3 h-3 rounded-full bg-white transition-all"
                  style={{ left: offlineMode ? '2px' : 'calc(100% - 14px)' }}
                />
              </span>
              {offlineMode ? t('admin.offlineMode') : t('admin.onlineMode')}
            </button>

            {/* Open DemoStacker (online only) */}
            {!offlineMode && (
              <a
                href="/hub"
                target="_blank"
                className="text-xs transition-colors hover:opacity-80"
                style={{ color: 'var(--text-dim)' }}
              >
                {t('admin.viewHub')}
              </a>
            )}

            {/* Sign out */}
            <button
              onClick={handleSignOut}
              className="text-xs px-2 py-1 rounded transition-colors hover:opacity-80"
              style={{ color: 'var(--text-dim)' }}
            >
              {t('common.signOut')}
            </button>

            {/* Primary action */}
            {offlineMode ? (
              <>
                <button
                  onClick={downloadConfig}
                  className="text-xs transition-colors hover:opacity-80"
                  style={{ color: 'var(--text-dim)' }}
                >
                  {saveStatus === 'downloaded' ? t('admin.downloaded') : t('admin.configOnly')}
                </button>
                <button
                  onClick={downloadUsbBundle}
                  disabled={bundleStatus === 'loading'}
                  className="px-4 py-2 rounded-lg font-semibold text-sm transition-all disabled:opacity-60"
                  style={{ backgroundColor: bundleStatus === 'error' ? '#7f1d1d' : 'var(--surface-hover)', color: 'var(--text)' }}
                >
                  {bundleLabel}
                </button>
              </>
            ) : (
              <button
                onClick={saveToApp}
                className="px-4 py-2 rounded-lg font-semibold text-sm transition-all"
                style={{ backgroundColor: '#6366F1', color: '#fff' }}
              >
                {saveStatus === 'saved' ? t('admin.saved') : t('admin.saveToApp')}
              </button>
            )}
          </div>
        </div>

        {/* ── Events Panel ── */}
        <section
          className="mb-8 p-5 rounded-xl"
          style={{ background: 'var(--surface)', border: '1px solid var(--border)' }}
        >
          <h2 className="font-bold text-sm uppercase tracking-wider mb-3" style={{ color: 'var(--text-muted)' }}>
            {t('admin.events')}
          </h2>

          <div className="flex flex-wrap gap-2 mb-3">
            {config.events.map((event) => (
              <div
                key={event.id}
                className="relative flex items-center gap-2 rounded-lg px-3 py-2 cursor-pointer transition-all"
                style={{
                  background: event.id === editingEventId ? '#6366F1' : 'var(--surface-hover)',
                  border: `1px solid ${event.id === editingEventId ? '#6366F1' : 'var(--border)'}`,
                }}
                onClick={() => selectEvent(event.id)}
              >
                <input
                  type="text"
                  value={event.name}
                  onChange={(e) => { e.stopPropagation(); updateEventName(event.id, e.target.value) }}
                  onClick={(e) => e.stopPropagation()}
                  className="bg-transparent font-semibold text-sm focus:outline-none w-28"
                  style={{ color: event.id === editingEventId ? '#fff' : 'var(--text)' }}
                  title={t('admin.renameTitle')}
                />
                <button
                  onClick={(e) => { e.stopPropagation(); exportEvent(event) }}
                  className="text-xs opacity-50 hover:opacity-100 transition-opacity leading-none"
                  style={{ color: event.id === editingEventId ? '#fff' : 'var(--text)' }}
                  title={t('admin.exportEventTitle')}
                >
                  ⬇
                </button>
                {config.events.length > 1 && (
                  <button
                    onClick={(e) => { e.stopPropagation(); deleteEvent(event.id) }}
                    className="text-xs opacity-50 hover:opacity-100 transition-opacity leading-none"
                    style={{ color: event.id === editingEventId ? '#fff' : 'var(--text)' }}
                    title={t('admin.deleteEventTitle')}
                  >
                    ✕
                  </button>
                )}
              </div>
            ))}

            {showNewEventInput ? (
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={newEventName}
                  onChange={(e) => setNewEventName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') addEvent()
                    if (e.key === 'Escape') { setShowNewEventInput(false); setNewEventName('') }
                  }}
                  placeholder={t('admin.eventNamePlaceholder')}
                  autoFocus
                  className="rounded-lg px-3 py-2 text-sm focus:outline-none"
                  style={{ background: 'var(--input-bg)', border: '1px solid #6366F1', color: 'var(--text)', width: 160 }}
                />
                <button
                  onClick={addEvent}
                  className="px-3 py-2 rounded-lg text-sm font-semibold"
                  style={{ backgroundColor: '#6366F1', color: '#fff' }}
                >
                  {t('admin.add')}
                </button>
                <button
                  onClick={() => { setShowNewEventInput(false); setNewEventName('') }}
                  className="text-sm px-2"
                  style={{ color: 'var(--text-dim)' }}
                >
                  ✕
                </button>
              </div>
            ) : (
              <>
                <button
                  onClick={() => setShowNewEventInput(true)}
                  className="rounded-lg px-3 py-2 text-sm font-medium border transition-colors"
                  style={{ borderColor: 'var(--border)', color: 'var(--text-muted)' }}
                >
                  {t('admin.newEvent')}
                </button>
                <label
                  className="rounded-lg px-3 py-2 text-sm font-medium border transition-colors cursor-pointer"
                  style={{ borderColor: 'var(--border)', color: 'var(--text-muted)' }}
                  title={t('admin.importEventTitle')}
                >
                  {t('admin.importEvent')}
                  <input type="file" accept=".json" className="hidden" onChange={handleEventImport} />
                </label>
              </>
            )}
          </div>

          {editingEvent && (
            <p className="text-xs" style={{ color: 'var(--text-dim)' }}>
              {t('admin.editing')}{' '}
              <span className="font-semibold" style={{ color: '#6366F1' }}>
                {editingEvent.name}
              </span>{' '}
              · {editingEvent.topics.length} {t('admin.topicCount')} · {t('admin.editingInfo')}
            </p>
          )}
        </section>

        {/* Offline mode banner */}
        {offlineMode && (
          <div
            className="mb-8 p-4 rounded-xl"
            style={{ border: '1px solid var(--border)', background: 'var(--surface)' }}
          >
            <p className="font-semibold mb-2">{t('admin.offlineBannerTitle')}</p>
            <p className="text-sm mb-3" style={{ color: 'var(--text-muted)' }}>
              {t('admin.offlineBannerDesc')}
            </p>
            <ol className="text-sm list-decimal list-inside space-y-1 mb-4" style={{ color: 'var(--text-muted)' }}>
              <li>{t('admin.offlineStep1')}</li>
              <li>{t('admin.offlineStep2')}</li>
              <li>{t('admin.offlineStep3')} <code className="text-orange-400">demostacker/videos/</code>, <code className="text-orange-400">demostacker/images/</code>, {t('admin.offlineStep3b')} <code className="text-orange-400">demostacker/pdfs/</code></li>
              <li>{t('admin.offlineStep4')} <code className="text-orange-400">start-windows.bat</code> {t('admin.offlineStep4b')} <code className="text-orange-400">start-mac.sh</code></li>
            </ol>
            <div className="flex flex-wrap items-center gap-3">
              <button
                onClick={downloadUsbBundle}
                disabled={bundleStatus === 'loading'}
                className="px-4 py-2 rounded-lg font-semibold text-sm disabled:opacity-60 transition-all"
                style={{ backgroundColor: bundleStatus === 'error' ? '#7f1d1d' : 'var(--surface-hover)', color: 'var(--text)' }}
              >
                {bundleLabel}
              </button>
            </div>
            {bundleStatus === 'error' && (
              <p className="mt-3 text-xs text-red-400">
                {t('admin.bundleError')}
              </p>
            )}
          </div>
        )}

        {editingEvent && (
          <>
            {/* Loop / Idle Video URL */}
            <section
              className="mb-8 p-5 rounded-xl"
              style={{ background: 'var(--surface)', border: '1px solid var(--border)' }}
            >
              <h2 className="font-bold text-sm uppercase tracking-wider mb-3" style={{ color: 'var(--text-muted)' }}>
                {t('admin.loopVideoUrl')}
              </h2>
              {offlineMode ? (
                <div
                  className="w-full flex items-center rounded-lg text-sm"
                  style={{ background: 'var(--input-bg)', border: '1px solid var(--border)', color: 'var(--text)' }}
                >
                  <span className="pl-4 pr-1 select-none shrink-0" style={{ color: 'var(--text-muted)' }}>videos/</span>
                  <input
                    type="text"
                    value={getLocalFilename(editingEvent.loop_video_url)}
                    onChange={(e) => updateEditingEvent((ev) => ({ ...ev, loop_video_url: e.target.value ? 'videos/' + e.target.value : '' }))}
                    placeholder="intro.mp4"
                    className="flex-1 bg-transparent px-1 py-2.5 focus:outline-none"
                  />
                </div>
              ) : (
                <input
                  type="text"
                  value={editingEvent.loop_video_url}
                  onChange={(e) => updateEditingEvent((ev) => ({ ...ev, loop_video_url: e.target.value }))}
                  placeholder="https://youtube.com/... or /videos/intro.mp4"
                  className="w-full rounded-lg px-4 py-2.5 text-sm focus:outline-none"
                  style={{ background: 'var(--input-bg)', border: '1px solid var(--border)', color: 'var(--text)' }}
                />
              )}
            </section>

            <section className="mb-6">
              <div className="flex items-center justify-between mb-3">
                <h2 className="font-bold text-sm uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                  {t('admin.topics')} ({editingEvent.topics.length})
                </h2>
                <button
                  onClick={addTopic}
                  className="px-3 py-1.5 rounded-lg text-sm font-medium border transition-colors"
                  style={{ borderColor: '#6366F1', color: '#6366F1' }}
                >
                  {t('admin.addTopic')}
                </button>
              </div>

              <div className="space-y-2">
                {editingEvent.topics.map((topic, idx) => (
                  <div
                    key={topic.id}
                    className="rounded-xl overflow-hidden"
                    style={{ background: 'var(--surface)', border: '1px solid var(--border)' }}
                  >
                    {/* Topic header */}
                    <div className="flex items-center gap-3 px-4 py-3">
                      <div className="flex flex-col gap-0.5">
                        <button
                          onClick={() => moveTopic(topic.id, -1)}
                          disabled={idx === 0}
                          className="disabled:opacity-20 text-xs leading-none"
                          style={{ color: 'var(--text-dim)' }}
                        >▲</button>
                        <button
                          onClick={() => moveTopic(topic.id, 1)}
                          disabled={idx === editingEvent.topics.length - 1}
                          className="disabled:opacity-20 text-xs leading-none"
                          style={{ color: 'var(--text-dim)' }}
                        >▼</button>
                      </div>

                      <input
                        type="text"
                        value={topic.name}
                        onChange={(e) => updateTopicName(topic.id, e.target.value)}
                        className="flex-1 bg-transparent font-semibold text-sm py-0.5 focus:outline-none"
                        style={{ borderBottom: '1px solid var(--border)', color: 'var(--text)' }}
                      />

                      <button
                        onClick={() => setExpandedTopic(expandedTopic === topic.id ? null : topic.id)}
                        className="text-xs px-2 py-1 rounded transition-colors"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        {expandedTopic === topic.id ? t('admin.hide') : `${t('admin.items')} (${topic.videos.length})`}
                      </button>
                      <button
                        onClick={() => deleteTopic(topic.id)}
                        className="text-sm px-1"
                        style={{ color: '#ef4444' }}
                        title={t('admin.deleteTopicTitle')}
                      >✕</button>
                    </div>

                    {/* Videos list */}
                    {expandedTopic === topic.id && (
                      <div
                        className="px-4 pb-4"
                        style={{ borderTop: '1px solid var(--border)' }}
                      >
                        <div className="space-y-2 mt-3">
                          {topic.videos.map((video) => {
                            const localFolder = video.content_type === 'image' ? 'images' : video.content_type === 'pdf' ? 'pdfs' : 'videos'
                            return (
                            <div key={video.id} className="flex items-center gap-2">
                              <input
                                type="text"
                                value={video.title}
                                onChange={(e) => updateVideo(topic.id, video.id, 'title', e.target.value)}
                                placeholder={t('admin.titlePlaceholder')}
                                className="w-32 rounded px-2 py-1.5 text-xs focus:outline-none"
                                style={{ background: 'var(--input-bg)', border: '1px solid var(--border)', color: 'var(--text)' }}
                              />
                              {offlineMode ? (
                                <div
                                  className="flex-1 flex items-center rounded text-xs"
                                  style={{ background: 'var(--input-bg)', border: '1px solid var(--border)', color: 'var(--text)' }}
                                >
                                  <span className="pl-2 pr-0.5 select-none shrink-0" style={{ color: 'var(--text-muted)' }}>{localFolder}/</span>
                                  <input
                                    type="text"
                                    value={getLocalFilename(video.url)}
                                    onChange={(e) => updateVideo(topic.id, video.id, 'url', e.target.value ? `${localFolder}/` + e.target.value : '')}
                                    placeholder={`filename.${video.content_type === 'image' ? 'png' : video.content_type === 'pdf' ? 'pdf' : 'mp4'}`}
                                    className="flex-1 bg-transparent px-1 py-1.5 focus:outline-none"
                                  />
                                </div>
                              ) : (
                                <div className="flex-1 flex flex-col gap-1">
                                  <div className="flex items-center gap-1">
                                    <input
                                      type="text"
                                      value={video.url}
                                      onChange={(e) => updateVideo(topic.id, video.id, 'url', e.target.value)}
                                      placeholder={t('admin.urlPlaceholder')}
                                      className="flex-1 rounded px-2 py-1.5 text-xs focus:outline-none"
                                      style={{ background: 'var(--input-bg)', border: '1px solid var(--border)', color: 'var(--text)' }}
                                    />
                                    {supabase && user && (
                                      <label
                                        className="flex items-center justify-center w-7 h-7 rounded cursor-pointer shrink-0"
                                        style={{ background: 'var(--surface-hover)', border: '1px solid var(--border)' }}
                                        title={t('admin.uploadToCloud')}
                                      >
                                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ color: 'var(--text-muted)' }}>
                                          <path d="m21.44 11.05-9.19 9.19a6 6 0 0 1-8.49-8.49l8.57-8.57A4 4 0 1 1 18 8.84l-8.59 8.57a2 2 0 0 1-2.83-2.83l8.49-8.48"/>
                                        </svg>
                                        <input
                                          type="file"
                                          accept="video/mp4,video/webm,video/quicktime,image/png,image/jpeg,image/gif,image/svg+xml,image/webp,application/pdf,application/vnd.openxmlformats-officedocument.presentationml.presentation"
                                          className="hidden"
                                          onChange={(e) => {
                                            const file = e.target.files?.[0]
                                            if (file) handleFileUpload(topic.id, video, file)
                                            e.target.value = ''
                                          }}
                                        />
                                      </label>
                                    )}
                                  </div>
                                  {uploadState[video.id] && (
                                    <div className="text-xs px-1">
                                      {uploadState[video.id].error ? (
                                        <span style={{ color: '#f87171' }}>{uploadState[video.id].error}</span>
                                      ) : uploadState[video.id].warning && uploadState[video.id].progress === 0 ? (
                                        <span style={{ color: '#f59e0b' }}>{uploadState[video.id].warning}</span>
                                      ) : (
                                        <span style={{ color: '#6366F1' }}>{t('admin.uploading')} {uploadState[video.id].progress}%</span>
                                      )}
                                    </div>
                                  )}
                                </div>
                              )}
                              <select
                                value={video.content_type ?? ''}
                                onChange={(e) => updateVideo(topic.id, video.id, 'content_type', (e.target.value as ContentType) || undefined)}
                                className="rounded px-1 py-1.5 text-xs focus:outline-none"
                                style={{ background: 'var(--input-bg)', border: '1px solid var(--border)', color: 'var(--text)', width: '88px' }}
                                title={t('admin.contentTypeTitle')}
                              >
                                <option value="">{t('admin.autoDetect')}</option>
                                <option value="video">Video</option>
                                <option value="image">Image</option>
                                <option value="pdf">PDF</option>
                                <option value="slides">Slides</option>
                                <option value="embed">Embed</option>
                              </select>
                              <button
                                onClick={() => deleteVideo(topic.id, video.id)}
                                className="text-sm px-1"
                                style={{ color: '#ef4444' }}
                              >✕</button>
                            </div>
                            )
                          })}
                        </div>
                        <div className="mt-3 flex items-center gap-4">
                          <button
                            onClick={() => addVideo(topic.id)}
                            className="text-xs transition-colors"
                            style={{ color: '#6366F1' }}
                          >
                            {t('admin.addItem')}
                          </button>
                          <button
                            onClick={() => setPickerTopicId(topic.id)}
                            className="text-xs transition-colors"
                            style={{ color: '#6366F1' }}
                          >
                            {t('admin.addFromDemos')}
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                ))}

                {editingEvent.topics.length === 0 && (
                  <p className="text-sm text-center py-8" style={{ color: 'var(--text-dim)' }}>
                    {t('admin.noTopics')}
                  </p>
                )}
              </div>
            </section>

            {/* Bulk Import from Excel */}
            <section
              className="mb-8 p-5 rounded-xl"
              style={{ background: 'var(--surface)', border: '1px solid var(--border)' }}
            >
              <h2 className="font-bold text-sm uppercase tracking-wider mb-1" style={{ color: 'var(--text-muted)' }}>
                {t('admin.bulkImport')}
              </h2>
              <p className="text-xs mb-3" style={{ color: 'var(--text-dim)' }}>
                {t('admin.bulkImportDesc')}{' '}
                <code className="text-orange-400">Topic Name</code>,{' '}
                <code className="text-orange-400">Video Title</code>,{' '}
                <code className="text-orange-400">Video URL</code>
                {' '}· {t('admin.bulkImportOptional')}{' '}
                <code className="text-orange-400">Content Type</code>{' '}
                <span>{t('admin.bulkImportOptionalValues')}</span>
              </p>
              <label
                className="inline-block cursor-pointer px-4 py-2 rounded-lg text-sm font-medium border transition-colors"
                style={{ borderColor: 'var(--border)', color: 'var(--text-muted)' }}
              >
                {t('admin.chooseFile')}
                <input type="file" accept=".xlsx,.xls" className="hidden" onChange={handleExcelUpload} />
              </label>
            </section>
          </>
        )}

        {/* Bottom save bar */}
        {!offlineMode && (
          <div
            className="p-4 rounded-xl flex items-center justify-between"
            style={{ background: 'var(--surface)', border: '1px solid var(--border)' }}
          >
            <p className="text-sm" style={{ color: 'var(--text-muted)' }}>
              {t('admin.saveBarDesc')}
            </p>
            <button
              onClick={saveToApp}
              className="ml-4 px-4 py-2 rounded-lg font-semibold text-sm whitespace-nowrap transition-all"
              style={{ backgroundColor: '#6366F1', color: '#fff' }}
            >
              {saveStatus === 'saved' ? t('admin.saved') : t('admin.saveToApp')}
            </button>
          </div>
        )}
      </div>

      {/* Add-from-demos picker */}
      {pickerTopicId && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          style={{ background: 'rgba(0,0,0,0.5)' }}
          onClick={() => setPickerTopicId(null)}
        >
          <div
            className="rounded-xl w-full max-w-lg max-h-[80vh] overflow-auto p-5"
            style={{ background: 'var(--surface)', border: '1px solid var(--border)', color: 'var(--text)' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-semibold">{t('admin.selectDemo')}</h3>
              <button onClick={() => setPickerTopicId(null)} className="text-sm" style={{ color: 'var(--text-muted)' }}>
                {t('admin.close')}
              </button>
            </div>
            {publishedDemos.length === 0 ? (
              <p className="text-sm" style={{ color: 'var(--text-muted)' }}>{t('admin.noPublishedDemos')}</p>
            ) : (
              <div className="grid grid-cols-2 gap-3">
                {publishedDemos.map((d) => (
                  <button
                    key={d.id}
                    onClick={() => addDemoItem(pickerTopicId, d)}
                    className="rounded-lg overflow-hidden text-left transition-transform hover:-translate-y-0.5"
                    style={{ border: '1px solid var(--border)', background: 'var(--bg)' }}
                  >
                    <div className="aspect-video overflow-hidden" style={{ background: 'var(--surface)' }}>
                      {d.cover ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={d.cover} alt={d.title} className="w-full h-full object-cover" />
                      ) : (
                        <div
                          className="w-full h-full flex items-center justify-center text-2xl font-bold"
                          style={{ background: 'linear-gradient(135deg,#6366F1,#14213D)', color: 'rgba(255,255,255,0.9)' }}
                        >
                          {(d.title?.trim()?.[0] ?? '?').toUpperCase()}
                        </div>
                      )}
                    </div>
                    <div className="px-2 py-1.5 text-xs font-medium truncate">{d.title}</div>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
