'use client'

import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { useTranslation } from 'react-i18next'
import type { User } from '@supabase/supabase-js'
import { supabase } from '@/lib/supabase'
import { useNotifications } from '@/lib/notifications-context'
import type { AppNotification } from '@/lib/notifications-service'
import type { DemoEvent } from '@/lib/types'
import { addStackToMyStacks, copySharedDemo } from '@/lib/studio/collab-service'
import { errorMessage } from '@/lib/studio/demo-service'

function timeAgo(iso: string, t: (k: string, o?: Record<string, unknown>) => string): string {
  const diff = Date.now() - Date.parse(iso)
  const m = Math.floor(diff / 60000)
  if (m < 1) return t('notifications.justNow')
  if (m < 60) return t('notifications.minutesAgo', { count: m })
  const h = Math.floor(m / 60)
  if (h < 24) return t('notifications.hoursAgo', { count: h })
  const d = Math.floor(h / 24)
  return t('notifications.daysAgo', { count: d })
}

/** The bell + dropdown inbox in the top bar. Drives the two collab action types. */
export default function NotificationBell() {
  const { t } = useTranslation()
  const router = useRouter()
  const { notifications, unreadCount, markRead, markAllRead } = useNotifications()
  const [open, setOpen] = useState(false)
  const [user, setUser] = useState<User | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [toast, setToast] = useState('')
  const rootRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!supabase) return
    supabase.auth.getUser().then(({ data }) => setUser(data.user ?? null))
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => setUser(s?.user ?? null))
    return () => sub.subscription.unsubscribe()
  }, [])

  // Close on outside click / Escape.
  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  const flash = (msg: string) => { setToast(msg); setTimeout(() => setToast(''), 2600) }

  const lineFor = (n: AppNotification): string => {
    const actor = n.payload.actor_name ?? t('notifications.someone')
    const title = n.payload.title ?? ''
    if (n.type === 'share_first_open') {
      return n.payload.viewer_label
        ? t('notifications.firstOpen', { viewer: n.payload.viewer_label, title })
        : t('notifications.firstOpenAnon', { title })
    }
    if (n.type === 'org_cert_submitted') return t('notifications.certSubmitted', { actor, title })
    if (n.type === 'org_cert_reviewed') {
      return n.payload.status === 'certified'
        ? t('notifications.certApproved', { title })
        : t('notifications.certRejected', { title })
    }
    if (n.type === 'org_folder_request') return t('notifications.folderRequested', { actor, title })
    if (n.type === 'org_join_request') return t('notifications.joinRequested', { actor })
    if (n.type === 'hub_question') {
      return n.payload.viewer_label
        ? t('notifications.hubQuestion', { viewer: n.payload.viewer_label, title })
        : t('notifications.hubQuestionAnon', { title })
    }
    if (n.payload.target_kind === 'stack') return t('notifications.sharedStack', { actor, title })
    if (n.payload.target_kind === 'demo') return t('notifications.sharedDemo', { actor, title })
    if (n.payload.target_kind === 'brand') return t('notifications.sharedTemplate', { actor, title })
    if (n.payload.target_kind === 'library_asset') return t('notifications.sharedAsset', { actor, title })
    return t('notifications.sharedGeneric', { actor, title })
  }

  const addStack = async (n: AppNotification) => {
    if (!user || !n.payload.stack_snapshot) return
    setBusyId(n.id)
    try {
      await addStackToMyStacks(supabase, user, n.payload.stack_snapshot as DemoEvent)
      await markRead(n.id)
      flash(t('notifications.added'))
    } catch (e) {
      flash(errorMessage(e))
    } finally {
      setBusyId(null)
    }
  }

  const copyDemo = async (n: AppNotification) => {
    if (!user || !supabase || !n.payload.demo_id) return
    setBusyId(n.id)
    try {
      const copy = await copySharedDemo(supabase, user, n.payload.demo_id, t('notifications.copySuffix'))
      await markRead(n.id)
      setOpen(false)
      router.push(`/studio/edit?id=${copy.id}`)
    } catch (e) {
      flash(errorMessage(e))
    } finally {
      setBusyId(null)
    }
  }

  const viewDemo = async (n: AppNotification) => {
    await markRead(n.id)
    setOpen(false)
    router.push('/studio/demos?view=shared')
  }

  // Admin: jump straight into the certification queue on the shared tab.
  const viewQueue = async (n: AppNotification) => {
    await markRead(n.id)
    setOpen(false)
    router.push('/studio/demos?view=shared&queue=1')
  }

  const viewJoinRequests = async (n: AppNotification) => {
    await markRead(n.id)
    setOpen(false)
    router.push('/org-admin/?tab=members')
  }

  const viewAnalytics = async (n: AppNotification) => {
    await markRead(n.id)
    setOpen(false)
    router.push(n.payload.share_id ? `/studio/analytics?share=${n.payload.share_id}` : '/studio/analytics')
  }

  return (
    <div ref={rootRef} style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
      <button
        onClick={() => setOpen((o) => !o)}
        title={t('notifications.title')}
        aria-label={t('notifications.title')}
        className="text-white/50 hover:text-white/90 transition-colors p-1 rounded"
        style={{ lineHeight: 1, position: 'relative' }}
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" />
          <path d="M13.73 21a2 2 0 0 1-3.46 0" />
        </svg>
        {unreadCount > 0 && (
          <span
            style={{
              position: 'absolute', top: -2, right: -2, minWidth: 16, height: 16, padding: '0 4px',
              borderRadius: 999, background: '#FA7A05', color: '#fff', fontSize: 10, fontWeight: 800,
              display: 'flex', alignItems: 'center', justifyContent: 'center', lineHeight: 1,
              border: '1.5px solid #14213D',
            }}
          >{unreadCount > 9 ? '9+' : unreadCount}</span>
        )}
      </button>

      {open && (
        <div
          className="cs-app"
          style={{
            position: 'absolute', top: 'calc(100% + 10px)', right: 0, width: 360, maxWidth: 'calc(100vw - 24px)',
            background: 'var(--panel)', color: 'var(--text)', border: '1px solid var(--panel-border)',
            borderRadius: 'var(--r-lg)', boxShadow: 'var(--sh-lg)', zIndex: 200, overflow: 'hidden',
            animation: 'cs-pop-tl 0.16s var(--ease)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '12px 14px', borderBottom: '1px solid var(--border)' }}>
            <b style={{ fontSize: 14 }}>{t('notifications.title')}</b>
            {unreadCount > 0 && (
              <button
                onClick={() => markAllRead()}
                style={{ border: 'none', background: 'none', color: 'var(--primary)', fontSize: 12.5, fontWeight: 600, cursor: 'pointer' }}
              >{t('notifications.markAllRead')}</button>
            )}
          </div>

          <div style={{ maxHeight: 400, overflowY: 'auto' }}>
            {notifications.length === 0 && (
              <p style={{ fontSize: 13, color: 'var(--text-muted)', textAlign: 'center', padding: '28px 16px', margin: 0 }}>
                {t('notifications.empty')}
              </p>
            )}
            {notifications.map((n) => {
              const isFirstOpen = n.type === 'share_first_open'
              const kind = isFirstOpen ? undefined : n.payload.target_kind
              const busy = busyId === n.id
              return (
                <div
                  key={n.id}
                  style={{
                    display: 'flex', gap: 10, padding: '12px 14px', borderBottom: '1px solid var(--border)',
                    background: n.read_at ? 'transparent' : 'var(--primary-softer)',
                  }}
                >
                  {!n.read_at && <span style={{ flexShrink: 0, width: 7, height: 7, borderRadius: 999, background: 'var(--primary)', marginTop: 6 }} />}
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <p style={{ margin: 0, fontSize: 13, lineHeight: 1.45 }}>{lineFor(n)}</p>
                    {n.payload.message && (
                      <p style={{ margin: '4px 0 0', fontSize: 12, color: 'var(--text-muted)', fontStyle: 'italic' }}>“{n.payload.message}”</p>
                    )}
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 8, flexWrap: 'wrap' }}>
                      {kind === 'stack' && (
                        <button onClick={() => addStack(n)} disabled={busy} className="btn btn-primary btn-sm">
                          {busy ? '…' : t('notifications.addToMyStacks')}
                        </button>
                      )}
                      {kind === 'demo' && (
                        <>
                          <button onClick={() => copyDemo(n)} disabled={busy} className="btn btn-primary btn-sm">
                            {busy ? '…' : t('notifications.createCopy')}
                          </button>
                          <button onClick={() => viewDemo(n)} className="btn btn-ghost btn-sm">{t('notifications.view')}</button>
                        </>
                      )}
                      {kind === 'library_asset' && (
                        <button onClick={() => viewDemo(n)} className="btn btn-ghost btn-sm">{t('notifications.view')}</button>
                      )}
                      {n.type === 'org_cert_submitted' && (
                        <button onClick={() => viewQueue(n)} className="btn btn-primary btn-sm">{t('notifications.review')}</button>
                      )}
                      {n.type === 'org_join_request' && (
                        <button onClick={() => viewJoinRequests(n)} className="btn btn-primary btn-sm">{t('notifications.review')}</button>
                      )}
                      {n.type === 'org_cert_reviewed' && (
                        <button onClick={() => viewDemo(n)} className="btn btn-ghost btn-sm">{t('notifications.view')}</button>
                      )}
                      {isFirstOpen && (
                        <button onClick={() => viewAnalytics(n)} className="btn btn-soft btn-sm">{t('notifications.viewAnalytics')}</button>
                      )}
                      {n.type === 'hub_question' && (
                        <>
                          {n.payload.viewer_email && (
                            <button
                              onClick={() => {
                                markRead(n.id)
                                window.open(
                                  `mailto:${n.payload.viewer_email}?subject=${encodeURIComponent(`Re: your question on "${n.payload.title ?? ''}"`)}`,
                                )
                              }}
                              className="btn btn-primary btn-sm"
                            >{t('notifications.reply')}</button>
                          )}
                          <button onClick={() => viewAnalytics(n)} className="btn btn-soft btn-sm">{t('notifications.viewAnalytics')}</button>
                        </>
                      )}
                      <span style={{ fontSize: 11, color: 'var(--text-dim)', marginLeft: 'auto' }}>{timeAgo(n.created_at, t)}</span>
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      )}

      {toast && (
        <div
          className="cs-app"
          style={{
            position: 'fixed', bottom: 24, left: '50%', transform: 'translateX(-50%)',
            background: '#14213D', color: '#fff', padding: '12px 20px', borderRadius: 'var(--r-md)',
            border: '1px solid var(--primary-border)', fontSize: 13.5, fontWeight: 600, zIndex: 300,
          }}
        >{toast}</div>
      )}
    </div>
  )
}
