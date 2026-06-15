'use client'

import { useEffect, useState, useCallback } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useTranslation } from 'react-i18next'
import { supabase } from '@/lib/supabase'
import { useOrg } from '@/lib/org-context'
import { useStudioAuth } from '@/components/studio/StudioAuthGate'
import { listDemos, deleteDemo, errorMessage } from '@/lib/studio/demo-service'
import type { DemoListItem } from '@/lib/studio/types'
import ShareModal, { type ShareTarget } from '@/components/share/ShareModal'
import CollabShareModal, { type CollabTarget } from '@/components/collab/CollabShareModal'
import { type CollabShare, copySharedDemo, listSharedWithMe } from '@/lib/studio/collab-service'
import SegmentedNav from '@/components/ui/SegmentedNav'

export default function MyDemosPage() {
  const { t, i18n } = useTranslation()
  const router = useRouter()
  const { user, online } = useStudioAuth()
  const { canCreate, loading: orgLoading } = useOrg()

  // Demos are a creator/admin surface; viewers don't have this tab — redirect them
  // to their Content Stacks home if they deep-link here.
  useEffect(() => {
    if (!orgLoading && !canCreate) router.replace('/studio/content')
  }, [orgLoading, canCreate, router])

  const [demos, setDemos] = useState<DemoListItem[]>([])
  const [loading, setLoading] = useState(true)
  const [shareTarget, setShareTarget] = useState<ShareTarget | null>(null)
  const [collabTarget, setCollabTarget] = useState<CollabTarget | null>(null)
  const [view, setView] = useState<'mine' | 'shared'>('mine')
  const [shared, setShared] = useState<CollabShare[]>([])
  const [busyCopyId, setBusyCopyId] = useState<string | null>(null)
  const [toast, setToast] = useState('')
  const flash = useCallback((msg: string) => { setToast(msg); setTimeout(() => setToast(''), 2600) }, [])

  // The notification "View" action deep-links here with ?view=shared.
  useEffect(() => {
    if (typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('view') === 'shared') {
      setView('shared')
    }
  }, [])

  useEffect(() => {
    if (view !== 'shared' || !supabase || !user) return
    listSharedWithMe(supabase, user, 'demo').then(setShared).catch(() => setShared([]))
  }, [view, user])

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

  const refresh = useCallback(() => {
    if (!supabase || !user) {
      setLoading(false)
      return
    }
    listDemos(supabase, user)
      .then(setDemos)
      .catch(() => setDemos([]))
      .finally(() => setLoading(false))
  }, [user])

  useEffect(refresh, [refresh])

  const remove = useCallback(
    async (id: string) => {
      if (!supabase) return
      if (!confirm('Delete this demo? This cannot be undone.')) return
      await deleteDemo(supabase, id)
      refresh()
    },
    [refresh],
  )

  const formatDate = useCallback(
    (iso: string) => {
      try {
        return new Date(iso).toLocaleDateString(i18n.language, { month: 'short', day: 'numeric', year: 'numeric' })
      } catch {
        return ''
      }
    },
    [i18n.language],
  )

  return (
    <div className="cs-app p-6 max-w-6xl mx-auto" style={{ color: 'var(--text)' }}>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold">{t('studio.myDemos')}</h1>
          <p className="text-sm mt-1" style={{ color: 'var(--text-muted)' }}>
            {t('studio.myDemosDesc')}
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

      {online && user && (
        <div className="mb-6">
          <SegmentedNav
            size="sm"
            activeKey={view}
            items={[
              { key: 'mine', label: t('collab.mine'), onSelect: () => setView('mine') },
              { key: 'shared', label: t('collab.sharedWithMe'), onSelect: () => setView('shared') },
            ]}
          />
        </div>
      )}

      {view === 'shared' ? (
        shared.length === 0 ? (
          <div className="rounded-xl p-10 text-center" style={{ border: '1px dashed var(--border)', color: 'var(--text-muted)' }}>
            <p>{t('collab.noShared')}</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {shared.map((s) => (
              <div
                key={s.id}
                className="rounded-xl overflow-hidden flex flex-col"
                style={{ background: 'var(--panel)', border: '1px solid var(--border)', boxShadow: 'var(--sh-sm)' }}
              >
                <div className="aspect-video flex items-center justify-center" style={{ background: 'linear-gradient(135deg, #FA7A05 0%, #14213D 100%)' }}>
                  <span className="text-4xl font-bold text-white/90">{(s.title?.trim()?.[0] ?? '?').toUpperCase()}</span>
                </div>
                <div className="flex flex-col gap-1 p-4 flex-1">
                  <h3 className="font-semibold leading-snug truncate">{s.title}</h3>
                  <div className="text-[11px] mt-1.5" style={{ color: 'var(--text-muted)' }}>
                    {t('collab.sharedOn', { date: formatDate(s.created_at) })}
                  </div>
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
        )
      ) : loading ? (
        <p style={{ color: 'var(--text-muted)' }}>{t('common.loading')}</p>
      ) : demos.length === 0 ? (
        <div
          className="rounded-xl p-10 text-center"
          style={{ border: '1px dashed var(--border)', color: 'var(--text-muted)' }}
        >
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
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {demos.map((d) => {
            const published = d.status === 'published'
            return (
              <div
                key={d.id}
                className="group rounded-xl overflow-hidden flex flex-col transition-all duration-150 hover:-translate-y-0.5"
                style={{ background: 'var(--panel)', border: '1px solid var(--border)', boxShadow: 'var(--sh-sm)' }}
                onMouseEnter={(e) => { e.currentTarget.style.boxShadow = '0 12px 32px rgba(0,0,0,0.18)'; e.currentTarget.style.borderColor = 'rgba(250, 122, 5,0.5)' }}
                onMouseLeave={(e) => { e.currentTarget.style.boxShadow = 'var(--sh-sm)'; e.currentTarget.style.borderColor = 'var(--border)' }}
              >
                {/* Cover */}
                <Link href={`/studio/edit?id=${d.id}`} className="relative block aspect-video overflow-hidden" style={{ background: 'var(--bg)' }}>
                  {d.cover ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={d.cover}
                      alt={d.title}
                      loading="lazy"
                      className="w-full h-full object-cover transition-transform duration-200 group-hover:scale-[1.03]"
                    />
                  ) : (
                    <div
                      className="w-full h-full flex items-center justify-center"
                      style={{ background: 'linear-gradient(135deg, #FA7A05 0%, #14213D 100%)' }}
                    >
                      <span className="text-4xl font-bold text-white/90">
                        {(d.title?.trim()?.[0] ?? '?').toUpperCase()}
                      </span>
                    </div>
                  )}
                  <span
                    className="absolute top-2 right-2 text-[10px] font-bold uppercase px-2 py-0.5 rounded-full backdrop-blur-sm"
                    style={{
                      background: published ? 'rgba(34,197,94,0.9)' : 'rgba(0,0,0,0.55)',
                      color: '#fff',
                    }}
                  >
                    {d.status}
                  </span>
                </Link>

                {/* Body */}
                <div className="flex flex-col gap-1 p-4 flex-1">
                  <h3 className="font-semibold leading-snug truncate">{d.title}</h3>
                  {d.description ? (
                    <p className="text-xs line-clamp-2" style={{ color: 'var(--text-muted)' }}>
                      {d.description}
                    </p>
                  ) : (
                    <span className="text-xs italic" style={{ color: 'var(--text-dim)' }}>
                      {t('studio.noDescription')}
                    </span>
                  )}
                  <div className="text-[11px] mt-1.5" style={{ color: 'var(--text-muted)' }}>
                    {t('studio.stepCount', { count: d.stepCount })} · {t('studio.updatedOn', { date: formatDate(d.updated_at) })}
                  </div>

                  {/* Footer actions */}
                  <div className="flex items-center gap-2 mt-3 pt-3" style={{ borderTop: '1px solid var(--border)' }}>
                    <Link
                      href={`/studio/edit?id=${d.id}`}
                      className="px-3 py-1.5 rounded-md text-xs font-semibold text-white"
                      style={{ background: '#FA7A05' }}
                    >
                      {t('studio.edit')}
                    </Link>
                    {published && online && user && (
                      <button
                        onClick={() => setShareTarget({ kind: 'demo', demoId: d.id, title: d.title })}
                        className="px-3 py-1.5 rounded-md text-xs font-medium"
                        style={{ background: 'var(--bg)', color: '#FA7A05', border: '1px solid var(--border)' }}
                      >
                        {t('share.share')}
                      </button>
                    )}
                    {online && user && (
                      <button
                        onClick={() => setCollabTarget({ kind: 'demo', demoId: d.id, title: d.title })}
                        className="px-3 py-1.5 rounded-md text-xs font-medium"
                        style={{ background: 'var(--bg)', color: 'var(--text-muted)', border: '1px solid var(--border)' }}
                        title={t('collab.shareWithTeam')}
                      >
                        {t('collab.shareWithTeam')}
                      </button>
                    )}
                    <button
                      onClick={() => remove(d.id)}
                      className="ml-auto p-1.5 rounded-md opacity-60 hover:opacity-100 transition-opacity"
                      style={{ color: '#dc2626' }}
                      title={t('studio.delete')}
                      aria-label={t('studio.delete')}
                    >
                      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <polyline points="3 6 5 6 21 6" />
                        <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
                      </svg>
                    </button>
                  </div>
                </div>
              </div>
            )
          })}

          {/* Ghost "new demo" tile */}
          <button
            onClick={() => router.push('/studio/record')}
            className="rounded-xl flex flex-col items-center justify-center gap-2 min-h-[220px] transition-colors"
            style={{ border: '1px dashed var(--border)', color: 'var(--text-muted)' }}
            onMouseEnter={(e) => { e.currentTarget.style.borderColor = '#FA7A05'; e.currentTarget.style.color = '#FA7A05' }}
            onMouseLeave={(e) => { e.currentTarget.style.borderColor = 'var(--border)'; e.currentTarget.style.color = 'var(--text-muted)' }}
          >
            <span className="text-3xl leading-none">+</span>
            <span className="text-sm font-medium">{t('studio.newDemo')}</span>
          </button>
        </div>
      )}

      {shareTarget && user && (
        <ShareModal target={shareTarget} user={user} onClose={() => setShareTarget(null)} />
      )}

      {collabTarget && user && (
        <CollabShareModal
          target={collabTarget}
          user={user}
          onClose={() => setCollabTarget(null)}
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
