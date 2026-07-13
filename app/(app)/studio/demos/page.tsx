'use client'

import { useEffect, useState, useCallback, useMemo, useRef } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useTranslation } from 'react-i18next'
import { supabase } from '@/lib/supabase'
import { useOrg } from '@/lib/org-context'
import { useStudioAuth } from '@/components/studio/StudioAuthGate'
import { listDemos, deleteDemo, errorMessage, getAssetUsageMap, type AssetUsageRef } from '@/lib/studio/demo-service'
import { listAssets, createAsset, updateAssetDetails, deleteAsset, ensureAssetCover } from '@/lib/studio/asset-service'
import { type DemoListItem, type LibraryAsset, type AssetKind, type DemoType, type DemoStatus, assetCoverUrl } from '@/lib/studio/types'
import ShareDialog, { type ShareDialogTarget } from '@/components/share/ShareDialog'
import { type CollabShare, copySharedDemo, copySharedAsset, listSharedWithMe } from '@/lib/studio/collab-service'
import ItemOverlay from '@/components/studio/hub/ItemOverlay'
import Menu from '@/components/ui/Menu'
import Modal from '@/components/ui/Modal'

type LibTab = 'demos' | 'assets' | 'shared'
type AssetFilter = AssetKind | 'all'
type SortKey = 'recent' | 'name'
type DemoTypeFilter = DemoType | 'all'
type DemoStatusFilter = DemoStatus | 'all'

// Per-kind accent + badge label key, mirroring the design's cv-video/image/slide/pdf.
const KIND_COLOR: Record<AssetKind, string> = {
  video: 'var(--primary-ink)',
  image: 'var(--coral)',
  slides: 'var(--green)',
  pdf: 'var(--teal)',
}
const KIND_LABEL: Record<AssetKind, string> = {
  video: 'library.kindVideo',
  image: 'library.kindImage',
  slides: 'library.kindSlides',
  pdf: 'library.kindPdf',
}

// Same idea for demo capture types — accent + label for the My Demos filter
// chips and the per-card type badge.
const DEMO_TYPE_COLOR: Record<DemoType, string> = {
  standard: 'var(--primary-ink)',
  video: 'var(--coral)',
  replica: 'var(--teal)',
  sandbox: 'var(--green)',
}
const DEMO_TYPE_LABEL: Record<DemoType, string> = {
  standard: 'library.demoTypeStandard',
  video: 'library.demoTypeVideo',
  replica: 'library.demoTypeReplica',
  sandbox: 'library.demoTypeSandbox',
}

const THUMB_PATTERN =
  'repeating-linear-gradient(135deg, var(--surface-hover) 0 9px, var(--input-bg) 9px 18px)'

function formatSize(bytes?: number | null): string {
  if (!bytes || bytes <= 0) return ''
  if (bytes < 1024) return `${bytes} B`
  const units = ['KB', 'MB', 'GB', 'TB']
  let v = bytes / 1024
  let i = 0
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024
    i++
  }
  return `${v < 10 ? v.toFixed(1) : Math.round(v)} ${units[i]}`
}

function formatDuration(seconds?: number | null): string {
  if (!seconds || seconds <= 0) return ''
  const m = Math.floor(seconds / 60)
  const s = Math.floor(seconds % 60)
  return `${m}:${s.toString().padStart(2, '0')}`
}

function KindIcon({ kind }: { kind: AssetKind }) {
  const common = { width: 11, height: 11, viewBox: '0 0 24 24' } as const
  if (kind === 'video')
    return (
      <svg {...common} fill="currentColor">
        <path d="M8 5v14l11-7z" />
      </svg>
    )
  if (kind === 'image')
    return (
      <svg {...common} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <rect x="3" y="4" width="18" height="16" rx="2" />
        <circle cx="8.5" cy="9.5" r="1.5" />
        <path d="M21 16l-5-5L5 20" />
      </svg>
    )
  if (kind === 'slides')
    return (
      <svg {...common} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <rect x="3" y="4" width="18" height="13" rx="2" />
        <path d="M12 17v3M9 20h6" />
      </svg>
    )
  return (
    <svg {...common} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
      <path d="M14 2v6h6" />
    </svg>
  )
}

export default function MyLibraryPage() {
  const { t, i18n } = useTranslation()
  const router = useRouter()
  const { user, online } = useStudioAuth()
  const { canCreate, loading: orgLoading, organization } = useOrg()

  // Library is a creator/admin surface; viewers don't have this tab — redirect them
  // to their Content Stacks home if they deep-link here.
  useEffect(() => {
    if (!orgLoading && !canCreate) router.replace('/studio/content')
  }, [orgLoading, canCreate, router])

  const [tab, setTab] = useState<LibTab>('demos')

  // My demos
  const [demos, setDemos] = useState<DemoListItem[]>([])
  const [loading, setLoading] = useState(true)
  const [demoFilter, setDemoFilter] = useState<DemoTypeFilter>('all')
  const [demoQuery, setDemoQuery] = useState('')
  const [demoStatus, setDemoStatus] = useState<DemoStatusFilter>('all')
  const [demoSort, setDemoSort] = useState<SortKey>('recent')
  const [demoView, setDemoView] = useState<'grid' | 'list'>('grid')

  // My assets
  const [assets, setAssets] = useState<LibraryAsset[]>([])
  const [assetsLoading, setAssetsLoading] = useState(true)
  const [filter, setFilter] = useState<AssetFilter>('all')
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState<SortKey>('recent')
  const [view, setView] = useState<'grid' | 'list'>('grid')
  const [upload, setUpload] = useState<{ current: number; total: number } | null>(null)
  const [dragOver, setDragOver] = useState(false)
  const [editTarget, setEditTarget] = useState<LibraryAsset | null>(null)
  const [previewAsset, setPreviewAsset] = useState<LibraryAsset | null>(null)
  // url → demos referencing it, for the "Used in N demos" indicator (null while loading).
  const [usage, setUsage] = useState<Map<string, AssetUsageRef[]> | null>(null)
  const fileInput = useRef<HTMLInputElement>(null)

  // Shared with me (demos + library assets)
  const [shared, setShared] = useState<CollabShare[]>([])
  const [busyCopyId, setBusyCopyId] = useState<string | null>(null)

  const [shareDialog, setShareDialog] = useState<{ target: ShareDialogTarget; initialTab: 'colleagues' | 'external'; allowExternal: boolean } | null>(null)
  const [toast, setToast] = useState('')
  const flash = useCallback((msg: string) => { setToast(msg); setTimeout(() => setToast(''), 2600) }, [])

  // The notification "View" action deep-links here with ?view=shared.
  useEffect(() => {
    if (typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('view') === 'shared') {
      setTab('shared')
    }
  }, [])

  const refreshDemos = useCallback(() => {
    if (!supabase || !user) { setLoading(false); return }
    listDemos(supabase, user).then(setDemos).catch(() => setDemos([])).finally(() => setLoading(false))
  }, [user])

  const refreshAssets = useCallback(() => {
    if (!supabase || !user) { setAssetsLoading(false); return }
    listAssets(supabase, user).then(setAssets).catch(() => setAssets([])).finally(() => setAssetsLoading(false))
  }, [user])

  useEffect(refreshDemos, [refreshDemos])
  useEffect(refreshAssets, [refreshAssets])

  // Usage indicator data — independent of the demo list so a failure here only
  // hides the "Used in N demos" line, never the assets themselves.
  useEffect(() => {
    if (!supabase || !user) return
    getAssetUsageMap(supabase, user).then(setUsage).catch(() => setUsage(null))
  }, [user])

  useEffect(() => {
    if (!supabase || !user) return
    listSharedWithMe(supabase, user, ['demo', 'library_asset'], organization?.id).then(setShared).catch(() => setShared([]))
  }, [user, organization?.id])

  // Backfill covers for videos/PDFs that predate auto-capture (or whose
  // capture failed at upload). Quiet and best-effort, two at a time; the ref
  // stops re-attempts for assets that failed this session.
  const coverAttempted = useRef<Set<string>>(new Set())
  useEffect(() => {
    if (!supabase || !user || !online) return
    const pending = assets.filter(
      (a) => (a.kind === 'video' || a.kind === 'pdf') && !a.thumb_url && !coverAttempted.current.has(a.id),
    )
    if (pending.length === 0) return
    pending.forEach((a) => coverAttempted.current.add(a.id))
    let cancelled = false
    const queue = [...pending]
    Promise.all([0, 1].map(async () => {
      while (queue.length > 0 && !cancelled) {
        const asset = queue.shift()!
        const thumb = await ensureAssetCover(supabase!, user, asset)
        if (thumb && !cancelled) {
          setAssets((prev) => prev.map((x) => (x.id === asset.id ? { ...x, thumb_url: thumb } : x)))
        }
      }
    }))
    return () => { cancelled = true }
  }, [assets, user, online])

  const copyShared = useCallback(async (demoId: string) => {
    if (!supabase || !user) return
    setBusyCopyId(demoId)
    try {
      const copy = await copySharedDemo(supabase, user, demoId, t('collab.copySuffix'))
      router.push(`/studio/edit?id=${copy.id}`)
    } catch (e) {
      flash(errorMessage(e))
    } finally {
      setBusyCopyId(null)
    }
  }, [user, router, t, flash])

  const removeDemo = useCallback(async (id: string) => {
    if (!supabase) return
    if (!confirm('Delete this demo? This cannot be undone.')) return
    await deleteDemo(supabase, id)
    refreshDemos()
  }, [refreshDemos])

  // Upload one or more files into the Library, then refresh the list.
  const handleFiles = useCallback(async (files: FileList | File[]) => {
    if (!supabase || !user) return
    const list = Array.from(files)
    if (!list.length) return
    for (let i = 0; i < list.length; i++) {
      setUpload({ current: i + 1, total: list.length })
      try {
        await createAsset(supabase, user, list[i])
      } catch (e) {
        flash(errorMessage(e))
      }
    }
    setUpload(null)
    refreshAssets()
  }, [user, refreshAssets, flash])

  const onDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    setDragOver(false)
    if (e.dataTransfer.files?.length) handleFiles(e.dataTransfer.files)
  }, [handleFiles])

  const removeAsset = useCallback(async (asset: LibraryAsset) => {
    if (!supabase || !user) return
    if (!confirm(t('library.deleteConfirm'))) return
    await deleteAsset(supabase, user, asset)
    refreshAssets()
  }, [user, t, refreshAssets])

  const saveDetails = useCallback(async (name: string, description: string, tags: string[]) => {
    if (!supabase || !editTarget) return
    try {
      await updateAssetDetails(supabase, editTarget.id, {
        name: name.trim() || editTarget.name,
        description,
        tags,
      })
      refreshAssets()
    } catch (e) {
      flash(errorMessage(e))
    }
    setEditTarget(null)
  }, [editTarget, refreshAssets, flash])

  // Save a colleague's shared asset into my own Library (re-uploads the bytes).
  const saveSharedAsset = useCallback(async (share: CollabShare) => {
    if (!supabase || !user || !share.asset_snapshot) return
    setBusyCopyId(share.id)
    try {
      await copySharedAsset(supabase, user, share.asset_snapshot)
      flash(t('library.savedToLibrary'))
      refreshAssets()
    } catch (e) {
      flash(errorMessage(e))
    } finally {
      setBusyCopyId(null)
    }
  }, [user, t, flash, refreshAssets])

  const formatDate = useCallback((iso: string) => {
    try {
      return new Date(iso).toLocaleDateString(i18n.language, { month: 'short', day: 'numeric', year: 'numeric' })
    } catch {
      return ''
    }
  }, [i18n.language])

  // Counts per kind for the filter chips, computed once over the loaded list.
  const kindCounts = useMemo(() => {
    const c: Record<AssetFilter, number> = { all: assets.length, video: 0, image: 0, slides: 0, pdf: 0 }
    for (const a of assets) c[a.kind]++
    return c
  }, [assets])

  const visibleAssets = useMemo(() => {
    const q = query.trim().toLowerCase()
    const matches = (a: LibraryAsset) =>
      !q ||
      a.name.toLowerCase().includes(q) ||
      (a.description ?? '').toLowerCase().includes(q) ||
      a.tags.some((tag) => tag.toLowerCase().includes(q))
    let list = assets.filter((a) => (filter === 'all' || a.kind === filter) && matches(a))
    if (sort === 'name') list = [...list].sort((a, b) => a.name.localeCompare(b.name, i18n.language))
    return list // 'recent' keeps the service's created_at-desc order
  }, [assets, filter, query, sort, i18n.language])

  const FILTERS: { key: AssetFilter; label: string }[] = [
    { key: 'all', label: t('library.filterAll') },
    { key: 'video', label: t('library.filterVideos') },
    { key: 'image', label: t('library.filterImages') },
    { key: 'slides', label: t('library.filterSlides') },
    { key: 'pdf', label: t('library.filterPdfs') },
  ]

  // Counts per capture type for the My Demos filter chips.
  const demoTypeCounts = useMemo(() => {
    const c: Record<DemoTypeFilter, number> = { all: demos.length, standard: 0, video: 0, replica: 0, sandbox: 0 }
    for (const d of demos) c[d.demo_type ?? 'standard']++
    return c
  }, [demos])

  const visibleDemos = useMemo(() => {
    const q = demoQuery.trim().toLowerCase()
    const matches = (d: DemoListItem) =>
      !q || d.title.toLowerCase().includes(q) || (d.description ?? '').toLowerCase().includes(q)
    let list = demos.filter(
      (d) =>
        (demoFilter === 'all' || (d.demo_type ?? 'standard') === demoFilter) &&
        (demoStatus === 'all' || d.status === demoStatus) &&
        matches(d),
    )
    if (demoSort === 'name') list = [...list].sort((a, b) => a.title.localeCompare(b.title, i18n.language))
    return list // 'recent' keeps the service's updated_at-desc order
  }, [demos, demoFilter, demoStatus, demoQuery, demoSort, i18n.language])

  // Clone Mode (`replica`) has no New Demo entry point, so its chip only
  // appears while such demos exist (or while it's the active filter).
  const DEMO_FILTERS: { key: DemoTypeFilter; label: string }[] = [
    { key: 'all', label: t('library.filterAll') },
    { key: 'standard', label: t('library.demoTypeStandard') },
    { key: 'video', label: t('library.demoTypeVideo') },
    { key: 'sandbox', label: t('library.demoTypeSandbox') },
    ...(demoTypeCounts.replica > 0 || demoFilter === 'replica'
      ? [{ key: 'replica' as const, label: t('library.demoTypeReplica') }]
      : []),
  ]

  return (
    <div className="cs-app p-6 max-w-6xl mx-auto" style={{ color: 'var(--text)' }}>
      {/* Header */}
      <div className="flex items-end justify-between gap-4 mb-6 flex-wrap">
        <div>
          <span className="block text-[11px] font-extrabold uppercase tracking-[0.1em]" style={{ color: 'var(--text-dim)' }}>
            {t('library.eyebrow')}
          </span>
          <h1 className="text-2xl font-bold mt-1.5">{t('library.title')}</h1>
          <p className="text-sm mt-1 max-w-xl" style={{ color: 'var(--text-muted)' }}>
            {t('library.subtitle')}
          </p>
        </div>
        <button
          onClick={() => router.push('/studio/record')}
          className="px-4 py-2 rounded-lg text-sm font-semibold text-white"
          style={{ background: '#FA7A05' }}
        >
          {t('studio.newDemo')}
        </button>
      </div>

      {!online && (
        <div
          className="mb-6 p-4 rounded-lg text-sm"
          style={{ background: 'rgba(244,123,32,0.08)', color: 'var(--text-muted)', border: '1px solid var(--border)' }}
        >
          {t('studio.offlineNotice')}
        </div>
      )}

      {/* Top tabs */}
      <div className="flex items-center gap-6 mb-6" style={{ borderBottom: '1px solid var(--border)' }}>
        {([
          { key: 'demos', label: t('library.tabDemos'), count: demos.length },
          { key: 'assets', label: t('library.tabAssets'), count: assets.length },
          { key: 'shared', label: t('library.tabShared'), count: shared.length },
        ] as { key: LibTab; label: string; count: number }[]).map((tb) => {
          const active = tab === tb.key
          return (
            <button
              key={tb.key}
              onClick={() => setTab(tb.key)}
              className="inline-flex items-center gap-2 pb-2.5 -mb-px text-[15px] font-bold"
              style={{
                color: active ? 'var(--text)' : 'var(--text-dim)',
                borderBottom: `2px solid ${active ? '#FA7A05' : 'transparent'}`,
              }}
            >
              {tb.label}
              <span
                className="text-[11px] font-extrabold px-1.5 py-0.5 rounded-full"
                style={{
                  fontFamily: 'var(--font-mono)',
                  background: active ? 'var(--primary-soft)' : 'var(--surface-hover)',
                  color: active ? 'var(--primary-ink)' : 'var(--text-muted)',
                }}
              >
                {tb.count}
              </span>
            </button>
          )
        })}
      </div>

      {/* ───────────────────────── MY DEMOS ───────────────────────── */}
      {tab === 'demos' && (
        loading ? (
          <p style={{ color: 'var(--text-muted)' }}>{t('common.loading')}</p>
        ) : demos.length === 0 ? (
          <div className="rounded-xl p-10 text-center" style={{ border: '1px dashed var(--border)', color: 'var(--text-muted)' }}>
            <p className="mb-4">{t('studio.noDemos')}</p>
            <button
              onClick={() => router.push('/studio/record')}
              className="px-4 py-2 rounded-lg text-sm font-semibold text-white"
              style={{ background: '#FA7A05' }}
            >
              {t('studio.recordFirst')}
            </button>
          </div>
        ) : (
          <>
            {/* Toolbar */}
            <div className="flex items-center gap-3 mb-4 flex-wrap">
              <div className="inline-flex gap-1.5 flex-wrap">
                {DEMO_FILTERS.map((f) => {
                  const on = demoFilter === f.key
                  return (
                    <button
                      key={f.key}
                      onClick={() => setDemoFilter(f.key)}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-full"
                      style={{
                        color: on ? '#fff' : 'var(--text-muted)',
                        background: on ? '#FA7A05' : 'var(--surface)',
                        border: `1px solid ${on ? '#FA7A05' : 'var(--border)'}`,
                        boxShadow: on ? 'var(--sh-primary)' : 'none',
                      }}
                    >
                      {f.label}
                      <span className="text-[11px]" style={{ fontFamily: 'var(--font-mono)', opacity: 0.7 }}>{demoTypeCounts[f.key]}</span>
                    </button>
                  )
                })}
              </div>

              <div className="flex-1" />

              <div className="inline-flex items-center gap-2 px-3 py-2 rounded-lg" style={{ background: 'var(--surface)', border: '1px solid var(--border)' }}>
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" style={{ color: 'var(--text-dim)' }}>
                  <circle cx="11" cy="11" r="7" />
                  <path d="M21 21l-4.3-4.3" />
                </svg>
                <input
                  value={demoQuery}
                  onChange={(e) => setDemoQuery(e.target.value)}
                  placeholder={t('library.demoSearchPlaceholder')}
                  className="bg-transparent outline-none text-sm w-40"
                  style={{ color: 'var(--text)' }}
                />
              </div>

              <div className="inline-flex gap-0.5 p-1 rounded-full" style={{ background: 'var(--surface)', border: '1px solid var(--border)' }}>
                {([
                  { key: 'all', label: t('library.demoStatusAll') },
                  { key: 'draft', label: t('library.demoStatusDraft') },
                  { key: 'published', label: t('library.demoStatusPublished') },
                ] as { key: DemoStatusFilter; label: string }[]).map((s) => {
                  const on = demoStatus === s.key
                  return (
                    <button
                      key={s.key}
                      onClick={() => setDemoStatus(s.key)}
                      className="px-3 py-1.5 rounded-full text-xs font-semibold"
                      style={{ color: on ? '#fff' : 'var(--text-muted)', background: on ? '#FA7A05' : 'transparent', boxShadow: on ? 'var(--sh-primary)' : 'none' }}
                    >
                      {s.label}
                    </button>
                  )
                })}
              </div>

              <div className="inline-flex gap-0.5 p-1 rounded-full" style={{ background: 'var(--surface)', border: '1px solid var(--border)' }}>
                {([
                  { key: 'recent', label: t('library.sortRecent') },
                  { key: 'name', label: t('library.sortName') },
                ] as { key: SortKey; label: string }[]).map((s) => {
                  const on = demoSort === s.key
                  return (
                    <button
                      key={s.key}
                      onClick={() => setDemoSort(s.key)}
                      className="px-3 py-1.5 rounded-full text-xs font-semibold"
                      style={{ color: on ? '#fff' : 'var(--text-muted)', background: on ? '#FA7A05' : 'transparent', boxShadow: on ? 'var(--sh-primary)' : 'none' }}
                    >
                      {s.label}
                    </button>
                  )
                })}
              </div>

              <div className="inline-flex gap-0.5 p-1 rounded-lg" style={{ background: 'var(--surface)', border: '1px solid var(--border)' }}>
                <button
                  onClick={() => setDemoView('grid')}
                  aria-label={t('library.gridView')}
                  title={t('library.gridView')}
                  className="grid place-items-center w-7 h-7 rounded-md"
                  style={{ color: demoView === 'grid' ? 'var(--primary-ink)' : 'var(--text-dim)', background: demoView === 'grid' ? 'var(--panel)' : 'transparent', boxShadow: demoView === 'grid' ? 'var(--sh-sm)' : 'none' }}
                >
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9"><rect x="3" y="3" width="7" height="7" rx="1.5" /><rect x="14" y="3" width="7" height="7" rx="1.5" /><rect x="3" y="14" width="7" height="7" rx="1.5" /><rect x="14" y="14" width="7" height="7" rx="1.5" /></svg>
                </button>
                <button
                  onClick={() => setDemoView('list')}
                  aria-label={t('library.listView')}
                  title={t('library.listView')}
                  className="grid place-items-center w-7 h-7 rounded-md"
                  style={{ color: demoView === 'list' ? 'var(--primary-ink)' : 'var(--text-dim)', background: demoView === 'list' ? 'var(--panel)' : 'transparent', boxShadow: demoView === 'list' ? 'var(--sh-sm)' : 'none' }}
                >
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round"><path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01" /></svg>
                </button>
              </div>
            </div>

            {visibleDemos.length === 0 ? (
              <div className="rounded-xl p-10 text-center" style={{ border: '1px dashed var(--border)', color: 'var(--text-muted)' }}>
                <p>{t('library.demoNoMatches')}</p>
              </div>
            ) : (
              <div className={demoView === 'list' ? 'flex flex-col gap-2.5' : 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5'}>
                {visibleDemos.map((d) => (
                  <DemoCard
                    key={d.id}
                    demo={d}
                    list={demoView === 'list'}
                    dateLabel={formatDate(d.updated_at)}
                    t={t}
                    onShare={online && user ? () => setShareDialog({ target: { kind: 'demo', demoId: d.id, title: d.title }, initialTab: d.status === 'published' ? 'external' : 'colleagues', allowExternal: d.status === 'published' }) : undefined}
                    onDelete={() => removeDemo(d.id)}
                  />
                ))}

                {/* Ghost "new demo" tile / row */}
                <button
                  onClick={() => router.push('/studio/record')}
                  className={
                    demoView === 'list'
                      ? 'rounded-xl flex items-center justify-center gap-2 py-3 transition-colors'
                      : 'rounded-xl flex flex-col items-center justify-center gap-2 min-h-[220px] transition-colors'
                  }
                  style={{ border: '1px dashed var(--border)', color: 'var(--text-muted)' }}
                  onMouseEnter={(e) => { e.currentTarget.style.borderColor = '#FA7A05'; e.currentTarget.style.color = '#FA7A05' }}
                  onMouseLeave={(e) => { e.currentTarget.style.borderColor = 'var(--border)'; e.currentTarget.style.color = 'var(--text-muted)' }}
                >
                  {demoView !== 'list' && <span className="text-3xl leading-none">+</span>}
                  <span className="text-sm font-medium">{t('studio.newDemo')}</span>
                </button>
              </div>
            )}
          </>
        )
      )}

      {/* ───────────────────────── MY ASSETS ───────────────────────── */}
      {tab === 'assets' && (
        <>
          <input
            ref={fileInput}
            type="file"
            multiple
            accept="video/*,image/*,application/pdf,.pptx,.ppt,.key,.odp"
            className="hidden"
            onChange={(e) => { if (e.target.files) handleFiles(e.target.files); e.target.value = '' }}
          />

          {/* Toolbar */}
          <div className="flex items-center gap-3 mb-4 flex-wrap">
            <div className="inline-flex gap-1.5 flex-wrap">
              {FILTERS.map((f) => {
                const on = filter === f.key
                return (
                  <button
                    key={f.key}
                    onClick={() => setFilter(f.key)}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-full"
                    style={{
                      color: on ? '#fff' : 'var(--text-muted)',
                      background: on ? '#FA7A05' : 'var(--surface)',
                      border: `1px solid ${on ? '#FA7A05' : 'var(--border)'}`,
                      boxShadow: on ? 'var(--sh-primary)' : 'none',
                    }}
                  >
                    {f.label}
                    <span className="text-[11px]" style={{ fontFamily: 'var(--font-mono)', opacity: 0.7 }}>{kindCounts[f.key]}</span>
                  </button>
                )
              })}
            </div>

            <div className="flex-1" />

            <div className="inline-flex items-center gap-2 px-3 py-2 rounded-lg" style={{ background: 'var(--surface)', border: '1px solid var(--border)' }}>
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" style={{ color: 'var(--text-dim)' }}>
                <circle cx="11" cy="11" r="7" />
                <path d="M21 21l-4.3-4.3" />
              </svg>
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t('library.searchPlaceholder')}
                className="bg-transparent outline-none text-sm w-40"
                style={{ color: 'var(--text)' }}
              />
            </div>

            <div className="inline-flex gap-0.5 p-1 rounded-full" style={{ background: 'var(--surface)', border: '1px solid var(--border)' }}>
              {([
                { key: 'recent', label: t('library.sortRecent') },
                { key: 'name', label: t('library.sortName') },
              ] as { key: SortKey; label: string }[]).map((s) => {
                const on = sort === s.key
                return (
                  <button
                    key={s.key}
                    onClick={() => setSort(s.key)}
                    className="px-3 py-1.5 rounded-full text-xs font-semibold"
                    style={{ color: on ? '#fff' : 'var(--text-muted)', background: on ? '#FA7A05' : 'transparent', boxShadow: on ? 'var(--sh-primary)' : 'none' }}
                  >
                    {s.label}
                  </button>
                )
              })}
            </div>

            <div className="inline-flex gap-0.5 p-1 rounded-lg" style={{ background: 'var(--surface)', border: '1px solid var(--border)' }}>
              <button
                onClick={() => setView('grid')}
                aria-label={t('library.gridView')}
                title={t('library.gridView')}
                className="grid place-items-center w-7 h-7 rounded-md"
                style={{ color: view === 'grid' ? 'var(--primary-ink)' : 'var(--text-dim)', background: view === 'grid' ? 'var(--panel)' : 'transparent', boxShadow: view === 'grid' ? 'var(--sh-sm)' : 'none' }}
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9"><rect x="3" y="3" width="7" height="7" rx="1.5" /><rect x="14" y="3" width="7" height="7" rx="1.5" /><rect x="3" y="14" width="7" height="7" rx="1.5" /><rect x="14" y="14" width="7" height="7" rx="1.5" /></svg>
              </button>
              <button
                onClick={() => setView('list')}
                aria-label={t('library.listView')}
                title={t('library.listView')}
                className="grid place-items-center w-7 h-7 rounded-md"
                style={{ color: view === 'list' ? 'var(--primary-ink)' : 'var(--text-dim)', background: view === 'list' ? 'var(--panel)' : 'transparent', boxShadow: view === 'list' ? 'var(--sh-sm)' : 'none' }}
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round"><path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01" /></svg>
              </button>
            </div>

            <button
              onClick={() => fileInput.current?.click()}
              disabled={!online || !user}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold text-white disabled:opacity-50"
              style={{ background: '#FA7A05' }}
            >
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M17 8l-5-5-5 5M12 3v12" /></svg>
              {t('library.uploadAsset')}
            </button>
          </div>

          {assetsLoading ? (
            <p style={{ color: 'var(--text-muted)' }}>{t('common.loading')}</p>
          ) : assets.length === 0 ? (
            /* Empty first-time state */
            <div
              onDragOver={(e) => { e.preventDefault(); setDragOver(true) }}
              onDragLeave={() => setDragOver(false)}
              onDrop={onDrop}
              onClick={() => fileInput.current?.click()}
              className="flex flex-col items-center justify-center gap-4 text-center rounded-2xl cursor-pointer"
              style={{ padding: '70px 24px', border: `2px dashed ${dragOver ? '#FA7A05' : 'var(--primary-border)'}`, background: 'var(--primary-soft)' }}
            >
              <span className="grid place-items-center rounded-xl" style={{ width: 64, height: 64, background: 'var(--panel)', color: 'var(--primary-ink)', boxShadow: 'var(--sh-sm)' }}>
                <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M17 8l-5-5-5 5M12 3v12" /></svg>
              </span>
              <div>
                <div className="text-lg font-extrabold" style={{ color: 'var(--text)' }}>{t('library.emptyTitle')}</div>
                <p className="mt-1.5 text-sm max-w-md mx-auto" style={{ color: 'var(--text-muted)' }}>{t('library.emptyDesc')}</p>
              </div>
              <button className="px-4 py-2 rounded-lg text-sm font-semibold text-white" style={{ background: '#FA7A05' }}>{t('library.browseFiles')}</button>
              <span className="text-xs" style={{ color: 'var(--text-dim)', fontFamily: 'var(--font-mono)' }}>{t('library.formats')}</span>
            </div>
          ) : (
            <>
              {/* Inline dropzone */}
              <div
                onDragOver={(e) => { e.preventDefault(); setDragOver(true) }}
                onDragLeave={() => setDragOver(false)}
                onDrop={onDrop}
                onClick={() => fileInput.current?.click()}
                className="flex items-center gap-4 mb-4 cursor-pointer rounded-xl"
                style={{ padding: '13px 16px', border: `1.5px dashed ${dragOver ? '#FA7A05' : 'var(--primary-border)'}`, background: 'var(--primary-soft)' }}
              >
                <span className="grid place-items-center rounded-xl flex-shrink-0" style={{ width: 40, height: 40, background: 'var(--panel)', color: 'var(--primary-ink)', boxShadow: 'var(--sh-sm)' }}>
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M17 8l-5-5-5 5M12 3v12" /></svg>
                </span>
                <div className="flex-1 min-w-0">
                  <div className="text-sm font-bold" style={{ color: 'var(--text)' }}>{upload ? t('library.uploading', { current: upload.current, total: upload.total }) : t('library.dropTitle')}</div>
                  <div className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>{t('library.dropHint')}</div>
                </div>
                <span className="text-[11px]" style={{ color: 'var(--text-dim)', fontFamily: 'var(--font-mono)' }}>{t('library.maxSize')}</span>
              </div>

              {visibleAssets.length === 0 ? (
                <div className="rounded-xl p-10 text-center" style={{ border: '1px dashed var(--border)', color: 'var(--text-muted)' }}>
                  <p>{t('library.noMatches')}</p>
                </div>
              ) : (
                <div className={view === 'list' ? 'flex flex-col gap-2.5' : 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4'}>
                  {visibleAssets.map((a) => (
                    <AssetCard
                      key={a.id}
                      asset={a}
                      list={view === 'list'}
                      dateLabel={formatDate(a.created_at)}
                      usedIn={usage ? usage.get(a.url) ?? [] : undefined}
                      t={t}
                      onPreview={() => setPreviewAsset(a)}
                      onShare={online && user ? () => setShareDialog({ target: { kind: 'library_asset', asset: a, title: a.name }, initialTab: 'colleagues', allowExternal: false }) : undefined}
                      onEdit={() => setEditTarget(a)}
                      onDownload={() => window.open(a.url, '_blank', 'noopener')}
                      onDelete={() => removeAsset(a)}
                    />
                  ))}
                </div>
              )}
            </>
          )}
        </>
      )}

      {/* ───────────────────────── SHARED ASSETS ───────────────────────── */}
      {tab === 'shared' && (() => {
        const sharedDemos = shared.filter((s) => s.target_kind === 'demo')
        const sharedAssets = shared.filter((s) => s.target_kind === 'library_asset' && s.asset_snapshot)
        if (sharedDemos.length === 0 && sharedAssets.length === 0) {
          return (
            <div className="rounded-xl p-10 text-center" style={{ border: '1px dashed var(--border)', color: 'var(--text-muted)' }}>
              <p>{t('collab.noShared')}</p>
            </div>
          )
        }
        return (
          <div className="flex flex-col gap-8">
            {sharedAssets.length > 0 && (
              <section>
                <h2 className="text-[11px] font-extrabold uppercase tracking-[0.1em] mb-3" style={{ color: 'var(--text-dim)' }}>
                  {t('library.sharedAssetsSection')}
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                  {sharedAssets.map((s) => {
                    const snap = s.asset_snapshot!
                    const cover = assetCoverUrl(snap)
                    return (
                      <div key={s.id} className="rounded-xl overflow-hidden flex flex-col" style={{ background: 'var(--panel)', border: '1px solid var(--border)', boxShadow: 'var(--sh-sm)' }}>
                        <button
                          onClick={() => setPreviewAsset(snap)}
                          className="relative block aspect-video overflow-hidden cursor-pointer"
                          style={{ background: cover ? 'var(--input-bg)' : THUMB_PATTERN }}
                          aria-label={t('library.preview')}
                        >
                          {cover && (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={cover} alt={snap.name} loading="lazy" className="absolute inset-0 w-full h-full object-cover" />
                          )}
                          <span
                            className="absolute top-2.5 left-2.5 inline-flex items-center gap-1.5 text-[11px] font-bold px-2 py-1 rounded-full"
                            style={{ background: 'var(--panel)', color: KIND_COLOR[snap.kind], boxShadow: 'var(--sh-sm)' }}
                          >
                            <KindIcon kind={snap.kind} />
                            {t(KIND_LABEL[snap.kind])}
                          </span>
                          {snap.kind === 'video' && snap.duration ? (
                            <span className="absolute bottom-2.5 right-2.5 text-[11px] font-bold text-white px-1.5 py-0.5 rounded" style={{ background: 'rgba(20,33,61,.78)', fontFamily: 'var(--font-mono)' }}>
                              {formatDuration(snap.duration)}
                            </span>
                          ) : null}
                        </button>
                        <div className="flex flex-col gap-1 p-4 flex-1">
                          <h3 className="font-semibold leading-snug truncate">{snap.name}</h3>
                          <div className="text-[11px] mt-1.5" style={{ color: 'var(--text-muted)' }}>{t('collab.sharedOn', { date: formatDate(s.created_at) })}</div>
                          {s.message && <p className="text-xs italic mt-1" style={{ color: 'var(--text-muted)' }}>“{s.message}”</p>}
                          <div className="flex items-center gap-2 mt-3 pt-3" style={{ borderTop: '1px solid var(--border)' }}>
                            <button
                              onClick={() => saveSharedAsset(s)}
                              disabled={busyCopyId === s.id || !online}
                              className="px-3 py-1.5 rounded-md text-xs font-semibold text-white disabled:opacity-50"
                              style={{ background: '#FA7A05' }}
                            >
                              {busyCopyId === s.id ? '…' : t('library.saveToLibrary')}
                            </button>
                            <button
                              onClick={() => setPreviewAsset(snap)}
                              className="px-3 py-1.5 rounded-md text-xs font-medium"
                              style={{ background: 'var(--bg)', color: '#FA7A05', border: '1px solid var(--border)' }}
                            >
                              {t('library.preview')}
                            </button>
                          </div>
                        </div>
                      </div>
                    )
                  })}
                </div>
              </section>
            )}
            {sharedDemos.length > 0 && (
              <section>
                {sharedAssets.length > 0 && (
                  <h2 className="text-[11px] font-extrabold uppercase tracking-[0.1em] mb-3" style={{ color: 'var(--text-dim)' }}>
                    {t('library.sharedDemosSection')}
                  </h2>
                )}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                  {sharedDemos.map((s) => (
                    <div key={s.id} className="rounded-xl overflow-hidden flex flex-col" style={{ background: 'var(--panel)', border: '1px solid var(--border)', boxShadow: 'var(--sh-sm)' }}>
                      <div className="aspect-video flex items-center justify-center" style={{ background: 'linear-gradient(135deg, #FA7A05 0%, #14213D 100%)' }}>
                        <span className="text-4xl font-bold text-white/90">{(s.title?.trim()?.[0] ?? '?').toUpperCase()}</span>
                      </div>
                      <div className="flex flex-col gap-1 p-4 flex-1">
                        <h3 className="font-semibold leading-snug truncate">{s.title}</h3>
                        <div className="text-[11px] mt-1.5" style={{ color: 'var(--text-muted)' }}>{t('collab.sharedOn', { date: formatDate(s.created_at) })}</div>
                        {s.message && <p className="text-xs italic mt-1" style={{ color: 'var(--text-muted)' }}>“{s.message}”</p>}
                        <div className="flex items-center gap-2 mt-3 pt-3" style={{ borderTop: '1px solid var(--border)' }}>
                          <button
                            onClick={() => s.demo_id && copyShared(s.demo_id)}
                            disabled={busyCopyId === s.demo_id}
                            className="px-3 py-1.5 rounded-md text-xs font-semibold text-white"
                            style={{ background: '#FA7A05' }}
                          >
                            {busyCopyId === s.demo_id ? '…' : t('collab.createCopy')}
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}
          </div>
        )
      })()}

      {/* Edit details dialog */}
      {editTarget && (
        <EditDetailsDialog asset={editTarget} t={t} onSave={saveDetails} onClose={() => setEditTarget(null)} />
      )}

      {/* Popup player / viewer for any asset kind */}
      {previewAsset && (
        <ItemOverlay
          item={{ id: previewAsset.id, title: previewAsset.name, url: previewAsset.url, content_type: previewAsset.kind, source: 'library' }}
          onClose={() => setPreviewAsset(null)}
        />
      )}

      {shareDialog && user && (
        <ShareDialog
          target={shareDialog.target}
          user={user}
          initialTab={shareDialog.initialTab}
          allowExternal={shareDialog.allowExternal}
          onClose={() => setShareDialog(null)}
          onSent={(n) => flash(t('collab.sharedToast', { count: n }))}
        />
      )}

      {toast && (
        <div
          style={{
            position: 'fixed', bottom: 24, left: '50%', transform: 'translateX(-50%)',
            background: '#14213D', color: '#fff', padding: '12px 20px', borderRadius: 13,
            border: '1px solid rgba(250,122,5,0.45)', fontSize: 13.5, fontWeight: 600, zIndex: 300,
          }}
        >
          {toast}
        </div>
      )}
    </div>
  )
}

// ─────────────────────────────────────────────────────────────────────────────
// Demo card — grid tile or list row depending on `list`.
// ─────────────────────────────────────────────────────────────────────────────
function DemoCard({
  demo: d, list, dateLabel, t, onShare, onDelete,
}: {
  demo: DemoListItem
  list: boolean
  dateLabel: string
  t: (k: string, o?: Record<string, unknown>) => string
  /** Absent while offline — hides the Share action. */
  onShare?: () => void
  onDelete: () => void
}) {
  const published = d.status === 'published'
  const type = d.demo_type ?? 'standard'

  const typeBadge = (
    <span
      className="inline-flex items-center flex-shrink-0 text-[10.5px] font-bold px-2 py-0.5 rounded-full"
      style={
        list
          ? { background: 'var(--surface-hover)', color: DEMO_TYPE_COLOR[type], border: '1px solid var(--border)' }
          : { background: 'var(--panel)', color: DEMO_TYPE_COLOR[type], boxShadow: 'var(--sh-sm)' }
      }
    >
      {t(DEMO_TYPE_LABEL[type])}
    </span>
  )

  const cover = d.cover ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={d.cover}
      alt={d.title}
      loading="lazy"
      className={list ? 'absolute inset-0 w-full h-full object-cover' : 'w-full h-full object-cover transition-transform duration-200 group-hover:scale-[1.03]'}
    />
  ) : (
    <div
      className={list ? 'absolute inset-0 flex items-center justify-center' : 'w-full h-full flex items-center justify-center'}
      style={{ background: 'linear-gradient(135deg, #FA7A05 0%, #14213D 100%)' }}
    >
      <span className={`${list ? 'text-2xl' : 'text-4xl'} font-bold text-white/90`}>{(d.title?.trim()?.[0] ?? '?').toUpperCase()}</span>
    </div>
  )

  const trashIcon = (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="3 6 5 6 21 6" />
      <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
    </svg>
  )

  if (list) {
    return (
      <div className="group flex items-stretch rounded-xl overflow-hidden" style={{ background: 'var(--panel)', border: '1px solid var(--border)', boxShadow: 'var(--sh-sm)' }}>
        <Link
          href={`/studio/edit?id=${d.id}`}
          className="relative flex-shrink-0 overflow-hidden"
          style={{ width: 150, background: 'var(--bg)', borderRight: '1px solid var(--border)' }}
        >
          {cover}
        </Link>
        <div className="flex items-center gap-4 flex-1 px-4 py-3 min-w-0">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 min-w-0">
              <h3 className="font-semibold text-sm leading-snug truncate">{d.title}</h3>
              {typeBadge}
            </div>
            {d.description ? (
              <p className="text-xs mt-0.5 truncate" style={{ color: 'var(--text-muted)' }}>{d.description}</p>
            ) : null}
          </div>
          <div className="hidden md:block text-[11px] flex-shrink-0" style={{ color: 'var(--text-muted)' }}>
            {t('studio.stepCount', { count: d.stepCount })} · {t('studio.updatedOn', { date: dateLabel })}
          </div>
          <span
            className="hidden sm:inline-flex flex-shrink-0 text-[10px] font-bold uppercase px-2 py-0.5 rounded-full"
            style={{ background: published ? 'rgba(34,197,94,0.9)' : 'rgba(0,0,0,0.55)', color: '#fff' }}
          >
            {t(published ? 'studio.published' : 'studio.draft')}
          </span>
          <div className="flex items-center gap-2 flex-shrink-0">
            <Link href={`/studio/edit?id=${d.id}`} className="px-3 py-1.5 rounded-md text-xs font-semibold text-white" style={{ background: '#FA7A05' }}>
              {t('studio.edit')}
            </Link>
            {onShare && (
              <button
                onClick={onShare}
                className="px-3 py-1.5 rounded-md text-xs font-medium"
                style={{ background: 'var(--bg)', color: '#FA7A05', border: '1px solid var(--border)' }}
              >
                {t('share.share')}
              </button>
            )}
            <button
              onClick={onDelete}
              className="p-1.5 rounded-md opacity-60 hover:opacity-100 transition-opacity"
              style={{ color: '#dc2626' }}
              title={t('studio.delete')}
              aria-label={t('studio.delete')}
            >
              {trashIcon}
            </button>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div
      className="group rounded-xl overflow-hidden flex flex-col transition-all duration-150 hover:-translate-y-0.5"
      style={{ background: 'var(--panel)', border: '1px solid var(--border)', boxShadow: 'var(--sh-sm)' }}
      onMouseEnter={(e) => { e.currentTarget.style.boxShadow = '0 12px 32px rgba(0,0,0,0.18)'; e.currentTarget.style.borderColor = 'rgba(250, 122, 5,0.5)' }}
      onMouseLeave={(e) => { e.currentTarget.style.boxShadow = 'var(--sh-sm)'; e.currentTarget.style.borderColor = 'var(--border)' }}
    >
      <Link href={`/studio/edit?id=${d.id}`} className="relative block aspect-video overflow-hidden" style={{ background: 'var(--bg)' }}>
        {cover}
        <span className="absolute top-2 left-2">{typeBadge}</span>
        <span
          className="absolute top-2 right-2 text-[10px] font-bold uppercase px-2 py-0.5 rounded-full backdrop-blur-sm"
          style={{ background: published ? 'rgba(34,197,94,0.9)' : 'rgba(0,0,0,0.55)', color: '#fff' }}
        >
          {t(published ? 'studio.published' : 'studio.draft')}
        </span>
      </Link>

      <div className="flex flex-col gap-1 p-4 flex-1">
        <h3 className="font-semibold leading-snug truncate">{d.title}</h3>
        {d.description ? (
          <p className="text-xs line-clamp-2" style={{ color: 'var(--text-muted)' }}>{d.description}</p>
        ) : (
          <span className="text-xs italic" style={{ color: 'var(--text-dim)' }}>{t('studio.noDescription')}</span>
        )}
        <div className="text-[11px] mt-1.5" style={{ color: 'var(--text-muted)' }}>
          {t('studio.stepCount', { count: d.stepCount })} · {t('studio.updatedOn', { date: dateLabel })}
        </div>

        <div className="flex items-center gap-2 mt-3 pt-3" style={{ borderTop: '1px solid var(--border)' }}>
          <Link href={`/studio/edit?id=${d.id}`} className="px-3 py-1.5 rounded-md text-xs font-semibold text-white" style={{ background: '#FA7A05' }}>
            {t('studio.edit')}
          </Link>
          {onShare && (
            <button
              onClick={onShare}
              className="px-3 py-1.5 rounded-md text-xs font-medium"
              style={{ background: 'var(--bg)', color: '#FA7A05', border: '1px solid var(--border)' }}
            >
              {t('share.share')}
            </button>
          )}
          <button
            onClick={onDelete}
            className="ml-auto p-1.5 rounded-md opacity-60 hover:opacity-100 transition-opacity"
            style={{ color: '#dc2626' }}
            title={t('studio.delete')}
            aria-label={t('studio.delete')}
          >
            {trashIcon}
          </button>
        </div>
      </div>
    </div>
  )
}

// ─────────────────────────────────────────────────────────────────────────────
// Asset card — grid tile or list row depending on `list`.
// ─────────────────────────────────────────────────────────────────────────────
function AssetCard({
  asset, list, dateLabel, usedIn, t, onPreview, onShare, onEdit, onDownload, onDelete,
}: {
  asset: LibraryAsset
  list: boolean
  dateLabel: string
  /** Demos referencing this asset; undefined while the usage map is loading. */
  usedIn?: AssetUsageRef[]
  t: (k: string, o?: Record<string, unknown>) => string
  onPreview: () => void
  /** Absent while offline — hides the Share action. */
  onShare?: () => void
  onEdit: () => void
  onDownload: () => void
  onDelete: () => void
}) {
  const color = KIND_COLOR[asset.kind]
  const meta: string[] = []
  if (dateLabel) meta.push(dateLabel)
  const size = formatSize(asset.size_bytes)
  if (size) meta.push(size)
  if (asset.kind === 'video') {
    const dur = formatDuration(asset.duration)
    if (dur) meta.push(dur)
  } else if (asset.width && asset.height) {
    meta.push(`${asset.width}×${asset.height}`)
  }

  const cover = assetCoverUrl(asset)

  const thumb = (
    <div
      onClick={onPreview}
      className={`${list ? 'relative flex-shrink-0' : 'relative'} cursor-pointer`}
      style={{
        height: list ? 'auto' : 128,
        width: list ? 150 : 'auto',
        background: cover ? 'var(--input-bg)' : THUMB_PATTERN,
        borderBottom: list ? 'none' : '1px solid var(--border)',
        borderRight: list ? '1px solid var(--border)' : 'none',
      }}
    >
      {cover && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={cover} alt={asset.name} loading="lazy" className="absolute inset-0 w-full h-full object-cover" />
      )}
      <span
        className="absolute top-2.5 left-2.5 inline-flex items-center gap-1.5 text-[11px] font-bold px-2 py-1 rounded-full"
        style={{ background: 'var(--panel)', color, boxShadow: 'var(--sh-sm)' }}
      >
        <KindIcon kind={asset.kind} />
        {t(KIND_LABEL[asset.kind])}
      </span>
      {asset.kind === 'video' && asset.duration ? (
        <span className="absolute bottom-2.5 right-2.5 text-[11px] font-bold text-white px-1.5 py-0.5 rounded" style={{ background: 'rgba(20,33,61,.78)', fontFamily: 'var(--font-mono)' }}>
          {formatDuration(asset.duration)}
        </span>
      ) : null}
      <button
        onClick={(e) => { e.stopPropagation(); onPreview() }}
        aria-label={t('library.preview')}
        title={t('library.preview')}
        className="absolute inset-0 m-auto grid place-items-center w-10 h-10 rounded-full text-white opacity-0 group-hover:opacity-100 focus-visible:opacity-100 transition-opacity"
        style={{ background: 'rgba(20,33,61,.78)', boxShadow: 'var(--sh-sm)' }}
      >
        {asset.kind === 'video' ? (
          <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z" /></svg>
        ) : (
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z" /><circle cx="12" cy="12" r="3" /></svg>
        )}
      </button>
    </div>
  )

  const usedInLabel =
    usedIn === undefined ? null : usedIn.length > 0 ? (
      <span
        className="text-[11px] font-semibold truncate"
        style={{ color: 'var(--text-muted)' }}
        title={usedIn.map((u) => u.title).join(', ')}
      >
        {t('library.usedInDemos', { count: usedIn.length })}
      </span>
    ) : (
      <span className="text-[11px] truncate" style={{ color: 'var(--text-dim)' }}>
        {t('library.notUsed')}
      </span>
    )

  const kebab = (
    <Menu
      align="end"
      trigger={
        <button className="grid place-items-center w-7 h-7 rounded-md" style={{ border: '1px solid var(--border)', background: 'var(--surface)', color: 'var(--text-dim)' }} aria-label="Actions">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor"><circle cx="5" cy="12" r="1.6" /><circle cx="12" cy="12" r="1.6" /><circle cx="19" cy="12" r="1.6" /></svg>
        </button>
      }
      items={[
        { label: t('library.preview'), onSelect: onPreview },
        ...(onShare ? [{ label: t('share.share'), onSelect: onShare }] : []),
        { label: t('library.editDetails'), onSelect: onEdit },
        { label: t('library.download'), onSelect: onDownload },
        { label: t('library.delete'), onSelect: onDelete, danger: true },
      ]}
    />
  )

  return (
    <div
      className={list ? 'group flex items-stretch rounded-2xl overflow-hidden' : 'group flex flex-col rounded-2xl overflow-hidden'}
      style={{ background: 'var(--panel)', border: '1px solid var(--border)', boxShadow: 'var(--sh-sm)' }}
    >
      {thumb}
      <div className={list ? 'flex items-center gap-4 flex-1 px-4 py-2.5 min-w-0' : 'flex flex-col gap-2 p-3.5 flex-1'}>
        <div className={list ? 'min-w-0 flex-1' : ''}>
          <div className="font-bold text-sm truncate" style={{ color: 'var(--text)' }}>{asset.name}</div>
          {!list && asset.description ? (
            <p className="text-xs mt-0.5 truncate" style={{ color: 'var(--text-muted)' }}>{asset.description}</p>
          ) : null}
          {!list && (
            <div className="flex items-center gap-1.5 text-[11px] mt-1 flex-wrap" style={{ color: 'var(--text-dim)' }}>
              {meta.map((m, i) => (
                <span key={i} className={i > 0 ? 'flex items-center gap-1.5' : ''}>
                  {i > 0 && <span>·</span>}
                  <span className={i === 0 ? '' : 'font-mono'} style={i === 0 ? undefined : { fontFamily: 'var(--font-mono)' }}>{m}</span>
                </span>
              ))}
            </div>
          )}
        </div>
        {list && (
          <div className="text-[11px] flex-shrink-0" style={{ color: 'var(--text-dim)', fontFamily: 'var(--font-mono)' }}>{meta.join(' · ')}</div>
        )}
        {asset.tags.length > 0 && (
          <div className={list ? 'hidden md:flex gap-1.5 flex-shrink-0' : 'flex flex-wrap gap-1.5'}>
            {asset.tags.map((tag) => (
              <span key={tag} className="text-[10.5px] font-semibold px-2 py-0.5 rounded-full" style={{ color: 'var(--text-muted)', background: 'var(--surface-hover)', border: '1px solid var(--border)' }}>{tag}</span>
            ))}
          </div>
        )}
        {list && <span className="hidden sm:block flex-shrink-0 max-w-[180px]">{usedInLabel}</span>}
        {!list && <div className="flex-1" />}
        <div className={list ? 'flex items-center gap-2 flex-shrink-0' : 'flex items-center gap-2 pt-2.5'} style={list ? undefined : { borderTop: '1px solid var(--border)' }}>
          {!list && usedInLabel}
          {!list && <div className="flex-1" />}
          {kebab}
        </div>
      </div>
    </div>
  )
}

// ─────────────────────────────────────────────────────────────────────────────
// Edit details dialog — name, description, and a tag chip editor.
// ─────────────────────────────────────────────────────────────────────────────
const FIELD_LABEL: React.CSSProperties = { color: 'var(--text-dim)' }
const FIELD_STYLE: React.CSSProperties = {
  background: 'var(--input-bg)', border: '1px solid var(--border)', color: 'var(--text)',
}

function EditDetailsDialog({
  asset, t, onSave, onClose,
}: {
  asset: LibraryAsset
  t: (k: string, o?: Record<string, unknown>) => string
  onSave: (name: string, description: string, tags: string[]) => void
  onClose: () => void
}) {
  const [name, setName] = useState(asset.name)
  const [description, setDescription] = useState(asset.description ?? '')
  const [tags, setTags] = useState<string[]>(asset.tags)
  const [tagInput, setTagInput] = useState('')

  const commitTag = () => {
    const tag = tagInput.trim().replace(/,+$/, '')
    setTagInput('')
    if (!tag) return
    setTags((prev) => (prev.some((x) => x.toLowerCase() === tag.toLowerCase()) ? prev : [...prev, tag]))
  }
  const onTagKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault()
      commitTag()
    } else if (e.key === 'Backspace' && tagInput === '' && tags.length > 0) {
      setTags((prev) => prev.slice(0, -1))
    }
  }

  return (
    <Modal open onClose={onClose} title={t('library.editDetailsTitle')}>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          // A tag still sitting in the input counts — nobody should lose it to a missed Enter.
          const last = tagInput.trim().replace(/,+$/, '')
          const finalTags = last && !tags.some((x) => x.toLowerCase() === last.toLowerCase()) ? [...tags, last] : tags
          onSave(name, description, finalTags)
        }}
        className="flex flex-col gap-4"
      >
        <label className="flex flex-col gap-1.5 text-[11px] font-extrabold uppercase tracking-[0.08em]" style={FIELD_LABEL}>
          {t('library.nameLabel')}
          <input
            autoFocus
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full px-3 py-2 rounded-lg text-sm font-normal normal-case tracking-normal outline-none"
            style={FIELD_STYLE}
          />
        </label>
        <label className="flex flex-col gap-1.5 text-[11px] font-extrabold uppercase tracking-[0.08em]" style={FIELD_LABEL}>
          {t('library.descriptionLabel')}
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder={t('library.descriptionPlaceholder')}
            rows={3}
            className="w-full px-3 py-2 rounded-lg text-sm font-normal normal-case tracking-normal outline-none resize-y"
            style={FIELD_STYLE}
          />
        </label>
        <div className="flex flex-col gap-1.5">
          <span className="text-[11px] font-extrabold uppercase tracking-[0.08em]" style={FIELD_LABEL}>{t('library.tagsLabel')}</span>
          <div className="flex flex-wrap items-center gap-1.5 px-2 py-1.5 rounded-lg" style={FIELD_STYLE}>
            {tags.map((tag) => (
              <span key={tag} className="inline-flex items-center gap-1 text-[11px] font-semibold pl-2 pr-1 py-0.5 rounded-full" style={{ color: 'var(--text-muted)', background: 'var(--surface-hover)', border: '1px solid var(--border)' }}>
                {tag}
                <button
                  type="button"
                  onClick={() => setTags((prev) => prev.filter((x) => x !== tag))}
                  aria-label={t('library.removeTag', { tag })}
                  className="grid place-items-center w-3.5 h-3.5 rounded-full hover:opacity-70"
                  style={{ color: 'var(--text-dim)' }}
                >
                  <svg width="9" height="9" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round"><path d="M6 6l12 12M18 6 6 18" /></svg>
                </button>
              </span>
            ))}
            <input
              value={tagInput}
              onChange={(e) => setTagInput(e.target.value)}
              onKeyDown={onTagKeyDown}
              onBlur={commitTag}
              placeholder={tags.length === 0 ? t('library.tagsPlaceholder') : ''}
              className="flex-1 min-w-[140px] bg-transparent outline-none text-sm py-1"
              style={{ color: 'var(--text)' }}
            />
          </div>
        </div>
        <div className="flex justify-end gap-2 mt-1">
          <button type="button" onClick={onClose} className="px-4 py-2 rounded-lg text-sm font-semibold" style={{ background: 'var(--surface)', color: 'var(--text)', border: '1px solid var(--border)' }}>
            {t('library.cancel')}
          </button>
          <button type="submit" className="px-4 py-2 rounded-lg text-sm font-semibold text-white" style={{ background: '#FA7A05' }}>
            {t('library.save')}
          </button>
        </div>
      </form>
    </Modal>
  )
}
