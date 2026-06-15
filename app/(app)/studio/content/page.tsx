'use client'

import { useEffect, useState, useCallback, useRef } from 'react'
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
import { Icons } from '@/components/studio/content/icons'
import { ContentThumb } from '@/components/studio/content/ContentThumb'
import { boothUrl } from '@/lib/event-url'
import ShareModal, { type ShareTarget } from '@/components/share/ShareModal'
import CollabShareModal, { type CollabTarget } from '@/components/collab/CollabShareModal'

function generateId() {
  return Math.random().toString(36).slice(2, 10)
}

function getLocalFilename(url: string): string {
  return url.replace(/^\/?(?:videos|images|pdfs)\//, '')
}

// Maps a content type to the redesign's coloured type badge.
const TYPE_BADGE: Record<string, { cls: string; glyph: keyof typeof Icons }> = {
  video:  { cls: 'type-video',     glyph: 'play' },
  image:  { cls: 'type-link',      glyph: 'image' },
  pdf:    { cls: 'type-storylane', glyph: 'file' },
  slides: { cls: 'type-storylane', glyph: 'cursor' },
  embed:  { cls: 'type-link',      glyph: 'link' },
}

export default function AdminPage() {
  const router = useRouter()
  const { t } = useTranslation()
  const [user, setUser] = useState<User | null>(null)
  const [authLoading, setAuthLoading] = useState(true)
  const [config, setConfig] = useState<AppConfig>({ events: [], activeEventId: '' })
  const [loading, setLoading] = useState(true)
  const [saveStatus, setSaveStatus] = useState<'idle' | 'saved' | 'downloaded'>('idle')
  const [saveState, setSaveState] = useState<'saved' | 'saving'>('saved')
  const [bundleStatus, setBundleStatus] = useState<'idle' | 'loading' | 'done' | 'error'>('idle')
  const [expandedTopic, setExpandedTopic] = useState<string | null>(null)
  const [editingEventId, setEditingEventId] = useState<string>('')
  const [showNewEventInput, setShowNewEventInput] = useState(false)
  const [newEventName, setNewEventName] = useState('')
  // "Add from demos" picker
  const [publishedDemos, setPublishedDemos] = useState<DemoListItem[]>([])
  const [pickerTopicId, setPickerTopicId] = useState<string | null>(null)
  // Transient confirmation toast
  const [toastMsg, setToastMsg] = useState('')
  // Share-this-stack modal target
  const [shareTarget, setShareTarget] = useState<ShareTarget | null>(null)
  const [collabTarget, setCollabTarget] = useState<CollabTarget | null>(null)
  // Drag-and-drop topic reordering
  const [dragTopicId, setDragTopicId] = useState<string | null>(null)
  const [dragOverTopicId, setDragOverTopicId] = useState<string | null>(null)
  const [topicDraggable, setTopicDraggable] = useState(false)
  // Drag-and-drop item (video) reordering — within a topic only
  const [dragVideo, setDragVideo] = useState<{ topicId: string; videoId: string } | null>(null)
  const [dragOverVideoId, setDragOverVideoId] = useState<string | null>(null)
  const [videoDraggable, setVideoDraggable] = useState(false)
  const endVideoDrag = () => { setDragVideo(null); setDragOverVideoId(null); setVideoDraggable(false) }
  // Auto-save: skip until initial load completes; debounce writes.
  const loadedRef = useRef(false)
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  const toast = useCallback((msg: string) => {
    setToastMsg(msg)
    setTimeout(() => setToastMsg(''), 2400)
  }, [])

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
    loadConfig(supabase, user).then((cfg) => {
      setConfig(cfg)
      // A ?event= deep-link (e.g. from global search) selects that stack if it exists.
      const urlEvent = typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('event') : null
      const deepLinked = urlEvent && cfg.events.some((e) => e.id === urlEvent) ? urlEvent : null
      setEditingEventId(deepLinked || cfg.activeEventId || cfg.events[0]?.id || '')
      setLoading(false)
      // Allow auto-save only after the initial load has populated state.
      requestAnimationFrame(() => { loadedRef.current = true })
    })
  }, [authLoading, user])

  // Load the user's published demos for the "Add from demos" picker.
  useEffect(() => {
    if (!supabase || !user) return
    listDemos(supabase, user)
      .then((all) => setPublishedDemos(all.filter((d) => d.status === 'published')))
      .catch(() => setPublishedDemos([]))
  }, [user])

  // The event currently being edited
  const editingEvent = config.events.find((e) => e.id === editingEventId) ?? config.events[0]
  // Online/offline is a per-event property; the toggle edits the active event.
  const offlineMode = !!editingEvent?.offline

  const selectEvent = (id: string) => {
    setEditingEventId(id)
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
    setConfig((c) => ({ ...c, events: [...c.events, newEvent], activeEventId: c.activeEventId || newEvent.id }))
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

  const duplicateEvent = (id: string) => {
    const src = config.events.find((e) => e.id === id)
    if (!src) return
    const newEvent: DemoEvent = {
      id: generateId(),
      name: t('content.copyOf', { name: src.name }),
      loop_video_url: src.loop_video_url,
      topics: src.topics.map((tp) => ({
        id: generateId(),
        name: tp.name,
        videos: tp.videos.map((v) => ({
          id: generateId(),
          title: v.title,
          url: v.url,
          content_type: v.content_type,
        })),
      })),
    }
    setConfig((c) => ({ ...c, events: [...c.events, newEvent], activeEventId: c.activeEventId || newEvent.id }))
    setEditingEventId(newEvent.id)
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

  const reorderTopic = (fromId: string | null, toId: string) => {
    if (!fromId || fromId === toId) return
    updateEditingEvent((e) => {
      const topics = [...e.topics]
      const from = topics.findIndex((t) => t.id === fromId)
      const to = topics.findIndex((t) => t.id === toId)
      if (from < 0 || to < 0) return e
      const [moved] = topics.splice(from, 1)
      topics.splice(to, 0, moved)
      return { ...e, topics }
    })
  }

  const endTopicDrag = () => {
    setDragTopicId(null)
    setDragOverTopicId(null)
    setTopicDraggable(false)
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

  const updateVideo = (topicId: string, videoId: string, field: keyof Video, value: string | ContentType | boolean | undefined) => {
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

  const reorderVideo = (topicId: string, fromId: string, toId: string) => {
    if (!fromId || fromId === toId) return
    updateEditingEvent((e) => ({
      ...e,
      topics: e.topics.map((t) => {
        if (t.id !== topicId) return t
        const videos = [...t.videos]
        const from = videos.findIndex((v) => v.id === fromId)
        const to = videos.findIndex((v) => v.id === toId)
        if (from < 0 || to < 0) return t
        const [moved] = videos.splice(from, 1)
        videos.splice(to, 0, moved)
        return { ...t, videos }
      }),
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
    updateEditingEvent((ev) => ({ ...ev, offline: !ev.offline }))
  }, [updateEditingEvent])

  // Auto-save: debounce config changes to localStorage + Supabase.
  useEffect(() => {
    if (!loadedRef.current) return
    setSaveState('saving')
    if (saveTimer.current) clearTimeout(saveTimer.current)
    saveTimer.current = setTimeout(async () => {
      await saveConfig(supabase, user, config)
      setSaveState('saved')
    }, 900)
    return () => { if (saveTimer.current) clearTimeout(saveTimer.current) }
  }, [config, user])

  // Booth Mode — mark the event being edited as the live event (the one the hub
  // displays), persist it, then open the hosted hub in a new tab. The hub reads
  // activeEventId from the saved config, so we persist before navigating.
  const goLive = useCallback(() => {
    if (!editingEvent) return
    const next = { ...config, activeEventId: editingEvent.id }
    setConfig(next)
    const url = boothUrl(window.location.origin, editingEvent)
    const tab = window.open('about:blank', '_blank')
    saveConfig(supabase, user, next).finally(() => {
      if (tab) tab.location.href = url
      else window.open(url, '_blank', 'noopener')
    })
  }, [config, editingEvent, user])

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

  const itemsTotal = editingEvent ? editingEvent.topics.reduce((n, tp) => n + tp.videos.length, 0) : 0
  const online = !offlineMode

  return (
    <div className="cs-app" style={{ minHeight: '100%', background: 'var(--bg)' }}>
      <div className="page rise">
        {/* Page head */}
        <div className="page-head">
          <div>
            <h1>{t('content.title')}</h1>
            <p>{t('content.subtitle')}</p>
          </div>
          <div className="spacer" />

          <span className="saved-chip">
            <span className={`saved-dot ${saveState === 'saving' ? 'busy' : ''}`} />
            {saveState === 'saving' ? t('content.saving') : t('content.allSaved')}
          </span>

          {supabase && user && (
            <button
              className="btn btn-ghost"
              onClick={() => editingEvent && setShareTarget({ kind: 'stack', stack: editingEvent, title: editingEvent.name })}
              disabled={!editingEvent}
              title={t('share.shareStackHint')}
            >
              <Icons.link size={16} /> {t('share.share')}
            </button>
          )}

          {supabase && user && (
            <button
              className="btn btn-ghost"
              onClick={() => editingEvent && setCollabTarget({ kind: 'stack', stack: editingEvent, title: editingEvent.name })}
              disabled={!editingEvent}
              title={t('collab.shareStackHint')}
            >
              <Icons.broadcast size={16} /> {t('collab.shareWithTeam')}
            </button>
          )}

          <button className="btn btn-primary" onClick={goLive} disabled={!editingEvent} title={t('content.boothModeHint')}>
            <Icons.broadcast size={16} /> {t('content.boothMode')}
          </button>
        </div>

        {/* Events sidebar + main editing column */}
        <div className="cs-layout">
          <aside className="events-rail">
            <div className="rail-list">
              {config.events.map((event) => {
                const active = event.id === editingEventId
                return (
                  <div
                    key={event.id}
                    role="button"
                    tabIndex={0}
                    className={`event-card ${active ? 'active' : ''}`}
                    onClick={() => selectEvent(event.id)}
                  >
                    <span className="event-ic"><Icons.layers size={19} /></span>
                    <span className="event-info">
                      <input
                        className="ev-name"
                        value={event.name}
                        onChange={(e) => updateEventName(event.id, e.target.value)}
                        onClick={(e) => e.stopPropagation()}
                        spellCheck={false}
                        title={t('admin.renameTitle')}
                      />
                      <span className="ev-meta">
                        {event.topics.length} {t('content.topicsWord', { count: event.topics.length })}
                        {event.id === config.activeEventId && (
                          <span className="live-pill"><span className="live-dot" />{t('content.live')}</span>
                        )}
                      </span>
                    </span>
                    <span className="event-actions">
                      <button className="ev-act" title={t('admin.exportEventTitle')} onClick={(e) => { e.stopPropagation(); exportEvent(event) }}>
                        <Icons.download />
                      </button>
                      <button className="ev-act" title={t('admin.duplicateEventTitle')} onClick={(e) => { e.stopPropagation(); duplicateEvent(event.id) }}>
                        <Icons.copy />
                      </button>
                      {config.events.length > 1 && (
                        <button className="ev-act" title={t('admin.deleteEventTitle')} onClick={(e) => { e.stopPropagation(); deleteEvent(event.id) }}>
                          <Icons.x />
                        </button>
                      )}
                    </span>
                  </div>
                )
              })}

              {showNewEventInput && (
                <div className="event-card" style={{ cursor: 'default' }}>
                  <span className="event-ic"><Icons.layers size={19} /></span>
                  <span className="event-info">
                    <input
                      autoFocus
                      className="ev-name"
                      value={newEventName}
                      onChange={(e) => setNewEventName(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') addEvent()
                        if (e.key === 'Escape') { setShowNewEventInput(false); setNewEventName('') }
                      }}
                      placeholder={t('admin.eventNamePlaceholder')}
                    />
                  </span>
                  <span className="event-actions">
                    <button className="ev-act" onClick={addEvent} title={t('admin.add')}><Icons.check /></button>
                    <button className="ev-act" onClick={() => { setShowNewEventInput(false); setNewEventName('') }}><Icons.x /></button>
                  </span>
                </div>
              )}
            </div>

            <div className="rail-add">
              {!showNewEventInput && (
                <button className="event-add" onClick={() => setShowNewEventInput(true)}>
                  <Icons.plus size={17} /> {t('admin.newEvent')}
                </button>
              )}
              <label className="event-add" title={t('admin.importEventTitle')}>
                <Icons.upload size={16} /> {t('admin.importEvent')}
                <input type="file" accept=".json" style={{ display: 'none' }} onChange={handleEventImport} />
              </label>
            </div>
          </aside>

          <div className="cs-main">
            {editingEvent && (
              <div className="cs-main-head">
                {t('content.editing')} <b>{editingEvent.name}</b>
                <span className="dotsep" />
                <span>{editingEvent.topics.length} {t('content.topicsWord', { count: editingEvent.topics.length })}</span>
                <span className="dotsep" />
                <span>{itemsTotal} {t('content.itemsTotal')}</span>
              </div>
            )}

            {/* Online / offline mode for this event */}
            {editingEvent && (
              <div className="cs-mode-bar">
                <button
                  className={`toggle ${online ? 'on' : ''}`}
                  onClick={toggleOfflineMode}
                  title={t('content.modeHint')}
                >
                  <span className="toggle-track"><span className="toggle-knob" /></span>
                  <Icons.globe size={15} /> {online ? t('admin.onlineMode') : t('admin.offlineMode')}
                </button>
                <span className="cs-mode-hint">{online ? t('content.onlineModeHint') : t('content.offlineModeHint')}</span>
                <span className="spacer" />
                <label className="cs-mode-hint" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  {t('share.purposeLabel')}
                  <select
                    value={editingEvent.purpose ?? 'event'}
                    onChange={(e) => updateEditingEvent((ev) => ({ ...ev, purpose: e.target.value as 'event' | 'share' }))}
                    style={{ background: 'var(--bg)', color: 'var(--text)', border: '1px solid var(--border)', borderRadius: 6, padding: '3px 8px', font: 'inherit' }}
                  >
                    <option value="event">{t('share.purposeEvent')}</option>
                    <option value="share">{t('share.purposeShare')}</option>
                  </select>
                </label>
              </div>
            )}

        {/* Offline setup banner */}
        {offlineMode && (
          <div className="card">
            <div className="card-head"><div>
              <div className="card-eyebrow">{t('admin.offlineBannerTitle')}</div>
              <div className="card-sub" style={{ marginTop: 2 }}>{t('admin.offlineBannerDesc')}</div>
            </div></div>
            <div className="card-body">
              <ol style={{ fontSize: 13, color: 'var(--ink-2)', lineHeight: 1.7, paddingLeft: 18, margin: '0 0 14px' }}>
                <li>{t('admin.offlineStep1')}</li>
                <li>{t('admin.offlineStep2')}</li>
                <li>{t('admin.offlineStep3')} <code>demostacker/videos/</code>, <code>demostacker/images/</code>, {t('admin.offlineStep3b')} <code>demostacker/pdfs/</code></li>
                <li>{t('admin.offlineStep4')} <code>start-windows.bat</code> {t('admin.offlineStep4b')} <code>start-mac.sh</code></li>
              </ol>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button className="btn btn-primary btn-sm" onClick={downloadUsbBundle} disabled={bundleStatus === 'loading'}>
                  <Icons.download size={15} /> {bundleLabel}
                </button>
                <button className="btn btn-ghost btn-sm" onClick={downloadConfig}>
                  {saveStatus === 'downloaded' ? t('admin.downloaded') : t('admin.configOnly')}
                </button>
              </div>
              {bundleStatus === 'error' && (
                <p style={{ marginTop: 12, fontSize: 12, color: 'var(--rose)' }}>{t('admin.bundleError')}</p>
              )}
            </div>
          </div>
        )}

        {editingEvent && (
          <>
            {/* Topics */}
            <div className="topics-bar">
              <h2>{t('admin.topics')}</h2>
              <span className="count-pill">{editingEvent.topics.length}</span>
              <div className="spacer" />
              <button className="btn btn-soft btn-sm" onClick={addTopic}><Icons.plus size={16} /> {t('admin.addTopic')}</button>
            </div>

            {editingEvent.topics.map((topic, idx) => {
              const open = expandedTopic === topic.id
              return (
                <div
                  key={topic.id}
                  className={`topic ${open ? 'open' : ''}${dragTopicId === topic.id ? ' dragging' : ''}${dragOverTopicId === topic.id && dragTopicId !== topic.id ? ' drag-over' : ''}`}
                  draggable={topicDraggable}
                  onDragStart={(e) => { setDragTopicId(topic.id); e.dataTransfer.effectAllowed = 'move' }}
                  onDragOver={(e) => { if (dragTopicId) { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; if (dragOverTopicId !== topic.id) setDragOverTopicId(topic.id) } }}
                  onDragLeave={() => setDragOverTopicId((id) => (id === topic.id ? null : id))}
                  onDrop={(e) => { e.preventDefault(); reorderTopic(dragTopicId, topic.id); endTopicDrag() }}
                  onDragEnd={endTopicDrag}
                >
                  <div className="topic-row">
                    <button
                      className="topic-grip"
                      title={t('content.dragToReorder')}
                      aria-label={t('content.dragToReorder')}
                      onMouseDown={() => setTopicDraggable(true)}
                      onMouseUp={() => setTopicDraggable(false)}
                      onClick={(e) => e.preventDefault()}
                    >
                      <Icons.grip />
                    </button>
                    <div className="reorder">
                      <button disabled={idx === 0} onClick={() => moveTopic(topic.id, -1)} title={t('content.moveUp')}><Icons.caretUp /></button>
                      <button disabled={idx === editingEvent.topics.length - 1} onClick={() => moveTopic(topic.id, 1)} title={t('content.moveDown')}><Icons.caretDown /></button>
                    </div>
                    <div className="topic-num">{idx + 1}</div>
                    <div className="topic-name">
                      <input className="nm" value={topic.name} onChange={(e) => updateTopicName(topic.id, e.target.value)} spellCheck={false} />
                    </div>
                    <span className="items-pill">
                      <Icons.film size={13} /> <b>{topic.videos.length}</b> {topic.videos.length === 1 ? t('content.item') : t('content.items')}
                    </span>
                    <div className="topic-tools">
                      <button className="tool" onClick={() => setExpandedTopic(open ? null : topic.id)} title={open ? t('admin.hide') : t('content.expand')}>
                        <Icons.chevDown className="chev" size={17} />
                      </button>
                      <button className="tool danger" onClick={() => deleteTopic(topic.id)} title={t('admin.deleteTopicTitle')}><Icons.trash /></button>
                    </div>
                  </div>

                  {open && (
                    <div className="items">
                      {topic.videos.map((video) => {
                        const localFolder = video.content_type === 'image' ? 'images' : video.content_type === 'pdf' ? 'pdfs' : 'videos'
                        const us = uploadState[video.id]
                        const badge = TYPE_BADGE[video.content_type ?? 'video'] ?? TYPE_BADGE.video
                        return (
                          <div
                            key={video.id}
                            className={`item${dragVideo?.videoId === video.id ? ' dragging' : ''}${dragOverVideoId === video.id && dragVideo?.videoId !== video.id ? ' drag-over' : ''}`}
                            draggable={videoDraggable}
                            onDragStart={(e) => { setDragVideo({ topicId: topic.id, videoId: video.id }); e.dataTransfer.effectAllowed = 'move' }}
                            onDragOver={(e) => { if (dragVideo?.topicId === topic.id) { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; if (dragOverVideoId !== video.id) setDragOverVideoId(video.id) } }}
                            onDragLeave={() => setDragOverVideoId((id) => (id === video.id ? null : id))}
                            onDrop={(e) => { e.preventDefault(); if (dragVideo) reorderVideo(topic.id, dragVideo.videoId, video.id); endVideoDrag() }}
                            onDragEnd={endVideoDrag}
                          >
                            <button
                              className="item-drag"
                              title={t('content.dragToReorder')}
                              aria-label={t('content.dragToReorder')}
                              onMouseDown={() => setVideoDraggable(true)}
                              onMouseUp={() => setVideoDraggable(false)}
                              onClick={(e) => e.preventDefault()}
                            >
                              <Icons.grip size={16} />
                            </button>
                            <ContentThumb item={video} />
                            <div className="item-main">
                              <div className="it-nm">
                                <input value={video.title} onChange={(e) => updateVideo(topic.id, video.id, 'title', e.target.value)} placeholder={t('admin.titlePlaceholder')} spellCheck={false} />
                              </div>
                              <div className="it-meta" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                                {offlineMode ? (
                                  <>
                                    <span className="mono">{localFolder}/</span>
                                    <input
                                      className="mono"
                                      style={{ flex: 1, minWidth: 0, background: 'none', border: 'none', outline: 'none', color: 'var(--ink-3)', font: 'inherit' }}
                                      value={getLocalFilename(video.url)}
                                      onChange={(e) => updateVideo(topic.id, video.id, 'url', e.target.value ? `${localFolder}/` + e.target.value : '')}
                                      placeholder={`filename.${video.content_type === 'image' ? 'png' : video.content_type === 'pdf' ? 'pdf' : 'mp4'}`}
                                    />
                                  </>
                                ) : (
                                  <>
                                    <input
                                      className="mono"
                                      style={{ flex: 1, minWidth: 0, background: 'none', border: 'none', outline: 'none', color: 'var(--ink-3)', font: 'inherit' }}
                                      value={video.url}
                                      onChange={(e) => updateVideo(topic.id, video.id, 'url', e.target.value)}
                                      placeholder={t('admin.urlPlaceholder')}
                                    />
                                    {supabase && user && (
                                      <label className="ev-act" title={t('admin.uploadToCloud')} style={{ cursor: 'pointer', flexShrink: 0 }}>
                                        <Icons.cloudUpload size={16} />
                                        <input
                                          type="file"
                                          accept="video/mp4,video/webm,video/quicktime,image/png,image/jpeg,image/gif,image/svg+xml,image/webp,application/pdf,application/vnd.openxmlformats-officedocument.presentationml.presentation"
                                          style={{ display: 'none' }}
                                          onChange={(e) => { const f = e.target.files?.[0]; if (f) handleFileUpload(topic.id, video, f); e.target.value = '' }}
                                        />
                                      </label>
                                    )}
                                  </>
                                )}
                              </div>
                              {us && (
                                <div className="it-meta">
                                  {us.error ? (
                                    <span style={{ color: 'var(--rose)' }}>{us.error}</span>
                                  ) : us.warning && us.progress === 0 ? (
                                    <span style={{ color: '#f59e0b' }}>{us.warning}</span>
                                  ) : (
                                    <span style={{ color: 'var(--primary-ink)' }}>{t('admin.uploading')} {us.progress}%</span>
                                  )}
                                </div>
                              )}
                            </div>
                            <button
                              className={`tool${video.loop ? ' on' : ''}`}
                              onClick={() => updateVideo(topic.id, video.id, 'loop', !video.loop)}
                              title={video.loop ? t('admin.loopOnTitle') : t('admin.loopOffTitle')}
                              aria-pressed={!!video.loop}
                            >
                              <Icons.repeat />
                            </button>
                            <select
                              className={`type-badge ${badge.cls}`}
                              style={{ appearance: 'none', WebkitAppearance: 'none', border: 'none', cursor: 'pointer' }}
                              value={video.content_type ?? ''}
                              onChange={(e) => updateVideo(topic.id, video.id, 'content_type', (e.target.value as ContentType) || undefined)}
                              title={t('admin.contentTypeTitle')}
                            >
                              <option value="">{t('admin.autoDetect')}</option>
                              <option value="video">Video</option>
                              <option value="image">Image</option>
                              <option value="pdf">PDF</option>
                              <option value="slides">Slides</option>
                              <option value="embed">Embed</option>
                            </select>
                            <button className="tool danger" onClick={() => deleteVideo(topic.id, video.id)} title={t('admin.deleteTopicTitle')}><Icons.x /></button>
                          </div>
                        )
                      })}

                      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                        <button className="add-item" onClick={() => addVideo(topic.id)}><Icons.plus size={15} /> {t('admin.addItem')}</button>
                        <button className="add-item" onClick={() => setPickerTopicId(topic.id)}><Icons.plus size={15} /> {t('admin.addFromDemos')}</button>
                      </div>
                    </div>
                  )}
                </div>
              )
            })}

            {editingEvent.topics.length === 0 && (
              <p style={{ textAlign: 'center', padding: '34px 0', color: 'var(--text-dim)', fontSize: 14 }}>{t('admin.noTopics')}</p>
            )}

            <button className="add-topic-row" onClick={addTopic}><Icons.plus size={18} /> {t('content.addAnother')}</button>

            {/* Loop video */}
            <div className="card" style={{ marginTop: 22 }}>
              <div className="card-head"><div>
                <div className="card-eyebrow">{t('content.idleTitle')}</div>
                <div className="card-sub" style={{ marginTop: 2 }}>{t('content.idleSub')}</div>
              </div></div>
              <div className="card-body">
                <div className="field">
                  <span className="fic"><Icons.video size={18} /></span>
                  {offlineMode && <span className="field-prefix">videos/</span>}
                  <input
                    value={offlineMode ? getLocalFilename(editingEvent.loop_video_url) : editingEvent.loop_video_url}
                    onChange={(e) =>
                      updateEditingEvent((ev) => ({
                        ...ev,
                        loop_video_url: offlineMode
                          ? (e.target.value ? 'videos/' + e.target.value : '')
                          : e.target.value,
                      }))
                    }
                    placeholder={offlineMode ? 'intro.mp4' : 'https://vimeo.com/…'}
                    spellCheck={false}
                  />
                  {editingEvent.loop_video_url && (
                    <span className="field-tag"><Icons.check size={13} /> {t('content.connected')}</span>
                  )}
                </div>
              </div>
            </div>

            {/* Bulk import */}
            <div className="card" style={{ marginTop: 22 }}>
              <div className="card-head"><div>
                <div className="card-eyebrow">{t('admin.bulkImport')}</div>
                <div className="card-sub" style={{ marginTop: 2 }}>{t('content.bulkImportSub')}</div>
              </div></div>
              <div className="card-body">
                <label className="btn btn-ghost btn-sm" style={{ cursor: 'pointer' }}>
                  <Icons.upload size={15} /> {t('admin.chooseFile')}
                  <input type="file" accept=".xlsx,.xls" style={{ display: 'none' }} onChange={handleExcelUpload} />
                </label>
              </div>
            </div>
          </>
        )}
          </div>
        </div>
      </div>

      {/* Toast */}
      <div className={`toast ${toastMsg ? 'show' : ''}`}>
        <span className="tc"><Icons.check size={16} /></span> {toastMsg}
      </div>

      {/* Add-from-demos picker */}
      {pickerTopicId && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          style={{ background: 'rgba(0,0,0,0.5)' }}
          onClick={() => setPickerTopicId(null)}
        >
          <div
            className="card"
            style={{ width: '100%', maxWidth: 520, maxHeight: '80vh', overflow: 'auto', margin: 0 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="card-body">
              <div className="flex items-center justify-between" style={{ marginBottom: 14 }}>
                <h3 style={{ fontWeight: 800, fontSize: 16 }}>{t('admin.selectDemo')}</h3>
                <button onClick={() => setPickerTopicId(null)} style={{ color: 'var(--ink-3)' }}><Icons.x /></button>
              </div>
              {publishedDemos.length === 0 ? (
                <p style={{ fontSize: 13, color: 'var(--ink-2)' }}>{t('admin.noPublishedDemos')}</p>
              ) : (
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                  {publishedDemos.map((d) => (
                    <button
                      key={d.id}
                      onClick={() => addDemoItem(pickerTopicId, d)}
                      className="item"
                      style={{ flexDirection: 'column', alignItems: 'stretch', padding: 0, overflow: 'hidden' }}
                    >
                      <div style={{ aspectRatio: '16 / 9', overflow: 'hidden', background: 'var(--cs-card-2)' }}>
                        {d.cover ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={d.cover} alt={d.title} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                        ) : (
                          <div style={{ width: '100%', height: '100%', display: 'grid', placeItems: 'center', fontSize: 22, fontWeight: 800, background: 'linear-gradient(135deg,var(--primary),var(--brand-bar))', color: 'rgba(255,255,255,0.9)' }}>
                            {(d.title?.trim()?.[0] ?? '?').toUpperCase()}
                          </div>
                        )}
                      </div>
                      <div style={{ padding: '8px 10px', fontSize: 12, fontWeight: 700, textAlign: 'left', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{d.title}</div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {shareTarget && user && (
        <ShareModal target={shareTarget} user={user} onClose={() => setShareTarget(null)} />
      )}

      {collabTarget && user && (
        <CollabShareModal target={collabTarget} user={user} onClose={() => setCollabTarget(null)} />
      )}
    </div>
  )
}
