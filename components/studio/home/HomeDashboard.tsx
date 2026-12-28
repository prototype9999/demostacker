'use client'

import { useEffect, useMemo, useState, type CSSProperties } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useTranslation } from 'react-i18next'
import { supabase } from '@/lib/supabase'
import { useOrg } from '@/lib/org-context'
import { useStudioAuth } from '@/components/studio/StudioAuthGate'
import { useDashboardData } from '@/components/studio/home/DashboardData'
import { listDemos } from '@/lib/studio/demo-service'
import { listOwnHubs } from '@/lib/studio/hub-service'
import { listOrgLibraryItems, type OrgLibraryItem } from '@/lib/studio/org-library-service'
import { resendInvite, formatWatch } from '@/lib/studio/share-service'
import type { DemoListItem, DemoType } from '@/lib/studio/types'
import type { Hub } from '@/lib/studio/hub-types'
import type { FollowUpStatus, ShareAnalyticsRow } from '@/lib/studio/share-types'
import SegmentedNav from '@/components/ui/SegmentedNav'
import SetupChecklist from '@/components/cloud/SetupChecklist'
import { StatusChip } from '@/components/studio/analytics/ui'
import { isSampleDemo } from '@/lib/onboarding/sample-catalog'
import { isSampleHub, workspaceLooksNew } from '@/lib/onboarding/seed-samples'
import { loadWelcomeState } from '@/lib/onboarding/welcome-state'
import { listLocalDemos } from '@/lib/onboarding/local-demos'

type Filter = 'all' | FollowUpStatus

const DEMO_TONE: Record<DemoType, { bg: string; fg: string }> = {
  standard: { bg: 'var(--coral-soft)', fg: 'var(--coral)' },
  video: { bg: 'var(--primary-soft)', fg: 'var(--primary-ink)' },
  replica: { bg: 'var(--teal-soft)', fg: 'var(--teal)' },
  sandbox: { bg: 'var(--teal-soft)', fg: 'var(--teal)' },
}

function IconPlus() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
      <path d="M12 5v14M5 12h14" />
    </svg>
  )
}
function IconVideo() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="3" y="6" width="12" height="12" rx="2" />
      <path d="m15 10 6-3v10l-6-3" />
    </svg>
  )
}

function relTime(iso: string | null | undefined, t: (k: string, o?: Record<string, unknown>) => string): string {
  if (!iso) return ''
  const ms = Date.now() - Date.parse(iso)
  const mins = Math.round(ms / 60000)
  if (mins < 1) return t('home.justNow')
  if (mins < 60) return t('home.minutesAgo', { count: mins })
  const hours = Math.round(mins / 60)
  if (hours < 24) return t('home.hoursAgo', { count: hours })
  const days = Math.round(hours / 24)
  if (days < 14) return t('home.daysAgo', { count: days })
  return new Date(iso).toLocaleDateString()
}

function daysSince(iso: string | null | undefined): number {
  if (!iso) return 0
  return Math.max(0, Math.floor((Date.now() - Date.parse(iso)) / 86400000))
}

function pctChange(current: number, prior: number): number | null {
  if (prior <= 0) return current > 0 ? null : 0
  return Math.round(((current - prior) / prior) * 100)
}

function firstName(fullName: string | null, email: string | null | undefined): string {
  const source = fullName?.trim() || email?.split('@')[0] || ''
  return source.split(/\s+/)[0] || ''
}

export default function HomeDashboard() {
  const { t, i18n } = useTranslation()
  const router = useRouter()
  const { user } = useStudioAuth()
  const { canCreate, hasFeature, organization, fullName, loading: orgLoading } = useOrg()
  const { data, loading: analyticsLoading, refresh } = useDashboardData()
  const [filter, setFilter] = useState<Filter>('all')
  const [demos, setDemos] = useState<DemoListItem[]>([])
  const [hubs, setHubs] = useState<Hub[]>([])
  const [cert, setCert] = useState<OrgLibraryItem[]>([])
  const [listsReady, setListsReady] = useState(false)
  const [listsFailed, setListsFailed] = useState(false)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [toast, setToast] = useState('')

  useEffect(() => {
    if (!supabase || !user) {
      listOwnHubs(null, null).then((h) => {
        setHubs(h)
        setDemos(listLocalDemos())
        setListsReady(true)
      }).catch(() => setListsReady(true))
      return
    }
    let cancelled = false
    Promise.all([
      listDemos(supabase, user),
      listOwnHubs(supabase, user),
      organization
        ? listOrgLibraryItems(supabase, organization.id).catch(() => [] as OrgLibraryItem[])
        : Promise.resolve([] as OrgLibraryItem[]),
    ]).then(([d, h, c]) => {
      if (cancelled) return
      setDemos(d)
      setHubs(h)
      setCert(c)
      setListsFailed(false)
      setListsReady(true)
    }).catch(() => {
      if (cancelled) return
      setListsFailed(true)
      setListsReady(true)
    })
    return () => { cancelled = true }
  }, [user, organization])

  useEffect(() => {
    if (!listsReady || orgLoading || listsFailed) return
    const author = !supabase || canCreate
    if (!author) return
    loadWelcomeState(supabase, user).then((state) => {
      if (!state.welcomeSeen && workspaceLooksNew(demos, hubs)) {
        router.replace('/studio/welcome/')
      }
    })
  }, [listsReady, listsFailed, orgLoading, canCreate, demos, hubs, user, router])

  const followRows = useMemo(
    () => (data?.rows ?? []).filter((r) => r.status === 'hot' || r.status === 'engaged' || r.status === 'stalled'),
    [data],
  )
  const reviews = useMemo(
    () => cert.filter((item) => item.status === 'rejected' && (!user || item.submitted_by === user.id)),
    [cert, user],
  )
  const visibleFollows = followRows.filter((r) => filter === 'all' || r.status === filter)
  const showReviews = filter === 'all'

  const pending = cert.filter((item) => item.status === 'pending').length
  const rejected = reviews.length
  const libraryOn = hasFeature('orgLibrary')
  const pulse = data?.pulse
  const viewsDelta = pctChange(pulse?.currentOpens ?? 0, pulse?.priorOpens ?? 0)
  const watchDelta = data?.kpis.avgWatchDeltaMs ?? 0

  const upcoming = hubs.filter((h) => !h.archived_at).slice(0, 3)
  const recent = demos.slice(0, 3)
  const name = orgLoading ? '' : firstName(fullName, user?.email)
  const followCount = visibleFollows.length + (showReviews ? reviews.length : 0)
  const dateLabel = new Intl.DateTimeFormat(i18n.language, { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date())

  const subtitle = followRows.length === 0
    ? t('home.subtitleNone')
    : t('home.subtitle', { count: followRows.length })

  const nudge = async (row: ShareAnalyticsRow) => {
    if (!supabase) return
    setBusyId(row.share.id)
    try {
      const sent = await resendInvite(supabase, row.share.id)
      setToast(t('share.nudgeSent', { count: sent }))
      refresh()
    } catch {
      setToast(t('share.actionFailed'))
    } finally {
      setBusyId(null)
      setTimeout(() => setToast(''), 2400)
    }
  }

  const loading = analyticsLoading || !listsReady

  return (
    <div style={{ maxWidth: 1200, margin: '0 auto', padding: '32px 40px 56px', display: 'flex', flexDirection: 'column', gap: 24 }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-end', justifyContent: 'space-between', gap: '16px 24px' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <span style={{ fontSize: 11, fontWeight: 700, letterSpacing: '0.12em', textTransform: 'uppercase', color: 'var(--primary-ink)' }}>
            {dateLabel}
          </span>
          <h1 style={{ margin: 0, fontSize: 30, fontWeight: 800, letterSpacing: '-0.03em', lineHeight: 1.1 }}>
            {name ? t('home.welcome', { name }) : t('home.welcomeNoName')}
          </h1>
          <p style={{ margin: 0, fontSize: 15, color: 'var(--text-muted)' }}>{subtitle}</p>
        </div>
        {canCreate && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
            <button type="button" className="btn btn-ghost" onClick={() => router.push('/studio/record')}>
              <IconVideo />
              {t('home.record')}
            </button>
            <button type="button" className="btn btn-primary" onClick={() => router.push('/studio/record')}>
              <IconPlus />
              {t('home.newDemo')}
            </button>
          </div>
        )}
      </div>

      <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
        <Link href="/studio/welcome/" className="btn btn-ghost btn-sm">{t('welcome.openGuide')}</Link>
      </div>

      <SetupChecklist
        demoCount={demos.filter((d) => !isSampleDemo(d.tags)).length}
        hubCount={hubs.filter((h) => !isSampleHub(h)).length}
        ready={listsReady}
      />

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 14 }}>
        <Kpi
          label={t('home.kpiViews')}
          value={loading ? '—' : (pulse?.currentOpens ?? 0).toLocaleString(i18n.language)}
          note={viewsNote(viewsDelta, t)}
          noteColor={viewsDelta != null && viewsDelta < 0 ? 'var(--rose)' : viewsDelta ? 'var(--green)' : 'var(--text-muted)'}
        />
        <Kpi
          label={t('home.kpiPresented')}
          value={loading ? '—' : String(pulse?.presented ?? 0)}
          note={t('home.kpiPresentedNote', { count: pulse?.presentedThisWeek ?? 0 })}
          noteColor="var(--text-muted)"
        />
        <Kpi
          label={t('home.kpiWatch')}
          value={loading ? '—' : formatWatch(data?.kpis.avgWatchMs ?? 0)}
          note={watchNote(watchDelta, t)}
          noteColor={watchDelta < 0 ? 'var(--rose)' : watchDelta > 0 ? 'var(--green)' : 'var(--text-muted)'}
        />
        <Kpi
          label={t('home.kpiCert')}
          value={loading ? '—' : libraryOn ? String(pending) : '0'}
          note={libraryOn
            ? (rejected > 0 ? t('home.kpiCertNote', { count: rejected }) : t('home.kpiCertNone'))
            : t('home.kpiCertOff')}
          noteColor={libraryOn && rejected > 0 ? 'var(--primary-ink)' : 'var(--text-muted)'}
        />
      </div>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 20, alignItems: 'flex-start' }}>
        <section aria-labelledby="fu-h" style={panelStyle('2 1 520px')}>
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginBottom: 14 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <h2 id="fu-h" style={h2}>{t('home.followTitle')}</h2>
              <span style={{ fontFamily: 'ui-monospace, monospace', fontSize: 12.5, fontWeight: 700, color: 'var(--primary-ink)', background: 'var(--primary-soft)', padding: '3px 10px', borderRadius: 'var(--r-pill)' }}>
                {followCount}
              </span>
            </div>
            <SegmentedNav
              size="sm"
              activeKey={filter}
              ariaLabel={t('home.followTitle')}
              items={[
                { key: 'all', label: t('home.filterAll'), onSelect: () => setFilter('all') },
                { key: 'hot', label: t('home.filterHot'), onSelect: () => setFilter('hot') },
                { key: 'engaged', label: t('home.filterEngaged'), onSelect: () => setFilter('engaged') },
                { key: 'stalled', label: t('home.filterStalled'), onSelect: () => setFilter('stalled') },
              ]}
            />
          </div>
          {loading ? (
            <p style={muted}>{t('common.loading')}</p>
          ) : visibleFollows.length === 0 && !(showReviews && reviews.length) ? (
            <p style={muted}>{t('home.followEmpty')}</p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column' }}>
              {visibleFollows.map((row) => (
                <FollowRow
                  key={row.share.id}
                  row={row}
                  busy={busyId === row.share.id}
                  onNudge={() => nudge(row)}
                  t={t}
                />
              ))}
              {showReviews && reviews.map((item) => (
                <div key={item.id} style={followRowStyle}>
                  <div style={{ flex: '1 1 300px', minWidth: 0, display: 'flex', flexDirection: 'column', gap: 5 }}>
                    <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
                      <StatusChip status="none" label={t('home.statusReview')} />
                      <span style={{ fontSize: 15, fontWeight: 700, letterSpacing: '-0.01em' }}>{item.snapshot.name}</span>
                      <span style={{ fontFamily: 'ui-monospace, monospace', fontSize: 12, color: 'var(--text-muted)' }}>{relTime(item.updated_at, t)}</span>
                    </div>
                    <span style={{ fontSize: 13.5, lineHeight: 1.5, color: 'var(--text-muted)' }}>
                      {item.review_note || t('home.followReview')}
                    </span>
                  </div>
                  <Link href="/studio/demos?view=shared&queue=1" className="btn btn-soft btn-sm" style={{ textDecoration: 'none' }}>
                    {t('home.actionReview')}
                  </Link>
                </div>
              ))}
            </div>
          )}
        </section>

        <section aria-labelledby="up-h" style={{ ...panelStyle('1 1 300px'), display: 'flex', flexDirection: 'column', gap: 14 }}>
          <h2 id="up-h" style={h2}>{t('home.comingTitle')}</h2>
          {upcoming.length === 0 ? (
            <p style={{ ...muted, margin: 0 }}>{t('home.comingEmpty')}</p>
          ) : upcoming.map((hub, i) => {
            const live = hub.status === 'live'
            const when = new Date(hub.updated_at)
            const day = live && i === 0
              ? t('home.today')
              : new Intl.DateTimeFormat(i18n.language, { weekday: 'short', day: 'numeric' }).format(when)
            return (
              <Link
                key={hub.id}
                href={`/studio/content?hub=${hub.id}&screen=preview`}
                style={{ display: 'flex', alignItems: 'center', gap: 14, padding: 12, border: '1px solid var(--border)', borderRadius: 'var(--r-lg)', background: 'var(--bg)', textDecoration: 'none', color: 'inherit' }}
              >
                <div style={{ flex: '0 0 64px', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 2, height: 56, borderRadius: 'var(--r-md)', background: live ? 'var(--primary)' : 'var(--surface-hover)', color: live ? '#14213D' : 'var(--text)' }}>
                  <span style={{ fontSize: 11, fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase' }}>{day}</span>
                  <span style={{ fontFamily: 'ui-monospace, monospace', fontSize: 13, fontWeight: 600 }}>{live ? t('home.live') : t('home.hubReady')}</span>
                </div>
                <div style={{ flex: '1 1 auto', minWidth: 0, display: 'flex', flexDirection: 'column', gap: 3 }}>
                  <span style={{ fontSize: 14, fontWeight: 700, letterSpacing: '-0.01em' }}>{hub.name}</span>
                  <span style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>
                    {t('home.topics', { count: hub.content?.topics?.length ?? 0 })}
                  </span>
                </div>
              </Link>
            )
          })}
          <Link href="/studio/content" style={{ fontSize: 13, fontWeight: 700, textDecoration: 'none', color: 'var(--primary-ink)' }}>
            {t('home.openContentLink')}
          </Link>
        </section>
      </div>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 20, alignItems: 'flex-start' }}>
        <section aria-labelledby="rd-h" style={{ ...panelStyle('2 1 520px'), display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
            <h2 id="rd-h" style={h2}>{t('home.recentTitle')}</h2>
            {canCreate && (
              <Link href="/studio/demos" style={{ fontSize: 13, fontWeight: 700, textDecoration: 'none', color: 'var(--primary-ink)' }}>
                {t('home.allDemos')}
              </Link>
            )}
          </div>
          {recent.length === 0 ? (
            <p style={{ ...muted, margin: 0 }}>{t('home.recentEmpty')}</p>
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 14 }}>
              {recent.map((demo) => {
                const tone = DEMO_TONE[demo.demo_type] ?? DEMO_TONE.standard
                const typeKey = demo.demo_type === 'video' ? 'library.demoTypeVideo'
                  : demo.demo_type === 'replica' ? 'library.demoTypeReplica'
                  : demo.demo_type === 'sandbox' ? 'library.demoTypeSandbox'
                  : 'library.demoTypeStandard'
                return (
                  <Link key={demo.id} href={!supabase ? `/d/?local=${encodeURIComponent(demo.id)}` : `/studio/edit?id=${demo.id}`} style={{ display: 'flex', flexDirection: 'column', gap: 10, padding: 12, border: '1px solid var(--border)', borderRadius: 'var(--r-lg)', background: 'var(--bg)', textDecoration: 'none', color: 'inherit' }}>
                    <div style={{ height: 96, borderRadius: 'var(--r-md)', border: '1px solid var(--border)', overflow: 'hidden', background: 'var(--surface)' }}>
                      {demo.cover ? (
                        <img src={demo.cover} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                      ) : (
                        <div style={{ width: '100%', height: '100%', background: 'repeating-linear-gradient(135deg, var(--surface-hover) 0 7px, var(--bg) 7px 14px)' }} />
                      )}
                    </div>
                    <span style={{ alignSelf: 'flex-start', fontSize: 11, fontWeight: 700, padding: '3px 8px', borderRadius: 'var(--r-pill)', background: tone.bg, color: tone.fg }}>
                      {t(typeKey)}
                    </span>
                    <span style={{ fontSize: 14, fontWeight: 700, letterSpacing: '-0.01em' }}>{demo.title}</span>
                    <span style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>{t('home.edited', { when: relTime(demo.updated_at, t) })}</span>
                  </Link>
                )
              })}
            </div>
          )}
        </section>

        <section aria-labelledby="en-h" style={{ ...panelStyle('1 1 300px'), display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 12 }}>
            <h2 id="en-h" style={h2}>{t('home.chartTitle')}</h2>
            <span style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--text-muted)' }}>{t('home.chartRange')}</span>
          </div>
          <ViewBars days={pulse?.days ?? []} language={i18n.language} label={t('home.chartLabel')} />
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <span style={{ fontSize: 11, fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase', color: 'var(--text)' }}>{t('home.mostViewed')}</span>
            {(pulse?.top.length ?? 0) === 0 ? (
              <span style={muted}>{t('home.mostEmpty')}</span>
            ) : pulse?.top.map((item) => (
              <div key={item.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
                <span style={{ fontSize: 13.5, fontWeight: 600, minWidth: 0 }}>{item.title}</span>
                <span style={{ fontFamily: 'ui-monospace, monospace', fontSize: 13, fontWeight: 600 }}>{item.views.toLocaleString(i18n.language)}</span>
              </div>
            ))}
          </div>
          <Link href="/studio/analytics" style={{ fontSize: 13, fontWeight: 700, textDecoration: 'none', color: 'var(--primary-ink)' }}>
            {t('home.openAnalytics')}
          </Link>
        </section>
      </div>

      {toast && (
        <div role="status" style={{ position: 'fixed', bottom: 24, right: 24, background: 'var(--panel)', border: '1px solid var(--border)', borderRadius: 'var(--r-md)', padding: '10px 14px', fontSize: 13, fontWeight: 600, boxShadow: 'var(--sh-md)' }}>
          {toast}
        </div>
      )}
    </div>
  )
}

function viewsNote(delta: number | null, t: (k: string, o?: Record<string, unknown>) => string): string {
  if (delta == null) return t('home.kpiViewsNew')
  if (delta > 0) return t('home.kpiViewsUp', { pct: delta })
  if (delta < 0) return t('home.kpiViewsDown', { pct: Math.abs(delta) })
  return t('home.kpiViewsFlat')
}

function watchNote(deltaMs: number, t: (k: string, o?: Record<string, unknown>) => string): string {
  if (Math.abs(deltaMs) < 1000) return t('home.kpiWatchFlat')
  const label = formatWatch(Math.abs(deltaMs))
  return deltaMs > 0 ? t('home.kpiWatchUp', { delta: label }) : t('home.kpiWatchDown', { delta: label })
}

function Kpi({ label, value, note, noteColor }: { label: string; value: string; note: string; noteColor: string }) {
  return (
    <div style={{ background: 'var(--panel)', border: '1px solid var(--border)', borderRadius: 'var(--r-lg)', boxShadow: 'var(--sh-sm)', padding: '18px 20px', display: 'flex', flexDirection: 'column', gap: 8 }}>
      <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-muted)' }}>{label}</span>
      <span style={{ fontFamily: 'ui-monospace, monospace', fontSize: 28, fontWeight: 600, letterSpacing: '-0.02em', lineHeight: 1.1 }}>{value}</span>
      <span style={{ fontSize: 12.5, fontWeight: 600, color: noteColor }}>{note}</span>
    </div>
  )
}

function FollowRow({
  row, busy, onNudge, t,
}: {
  row: ShareAnalyticsRow
  busy: boolean
  onNudge: () => void
  t: (k: string, o?: Record<string, unknown>) => string
}) {
  const who = row.firstOpenBy || row.recipientLabel || row.namedViewers[0]?.name || row.namedViewers[0]?.email
  const detail = row.status === 'hot'
    ? (who ? t('home.followHot', { who }) : t('home.followHotAnon'))
    : row.status === 'engaged'
      ? t('home.followEngaged', { count: row.opens })
      : t('home.followStalled', { count: daysSince(row.lastActivityAt || row.share.created_at) })
  const invite = row.share.audience === 'invite'
  const action = row.status === 'stalled' && invite
    ? t('home.actionNudge')
    : row.status === 'hot' && invite
      ? t('home.actionFollow')
      : t('home.actionView')
  const goAnalytics = (
    <Link href={`/studio/analytics?share=${row.share.id}`} className="btn btn-soft btn-sm" style={{ textDecoration: 'none' }}>
      {action}
    </Link>
  )
  return (
    <div style={followRowStyle}>
      <div style={{ flex: '1 1 300px', minWidth: 0, display: 'flex', flexDirection: 'column', gap: 5 }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
          <StatusChip status={row.status} label={t(row.status === 'hot' ? 'home.statusHot' : row.status === 'engaged' ? 'home.statusEngaged' : 'home.statusStalled')} />
          <span style={{ fontSize: 15, fontWeight: 700, letterSpacing: '-0.01em' }}>{row.share.title}</span>
          <span style={{ fontFamily: 'ui-monospace, monospace', fontSize: 12, color: 'var(--text-muted)' }}>
            {relTime(row.lastActivityAt, t)}
          </span>
        </div>
        <span style={{ fontSize: 13.5, lineHeight: 1.5, color: 'var(--text-muted)' }}>{detail}</span>
      </div>
      {invite && (row.status === 'hot' || row.status === 'stalled') ? (
        <button type="button" className="btn btn-soft btn-sm" disabled={busy} onClick={onNudge}>
          {busy ? '…' : action}
        </button>
      ) : goAnalytics}
    </div>
  )
}

function ViewBars({ days, language, label }: { days: { date: string; opens: number }[]; language: string; label: string }) {
  const max = Math.max(1, ...days.map((d) => d.opens))
  const summary = days.map((d) => `${d.date} ${d.opens}`).join(', ')
  return (
    <div role="img" aria-label={`${label}: ${summary}`} style={{ display: 'flex', alignItems: 'flex-end', gap: 10, height: 132, paddingBottom: 4, borderBottom: '1px solid var(--border)' }}>
      {days.map((d, i) => {
        const [y, m, day] = d.date.split('-').map(Number)
        const weekday = new Intl.DateTimeFormat(language, { weekday: 'short' }).format(new Date(y, (m || 1) - 1, day || 1))
        const last = i === days.length - 1
        return (
          <div key={d.date} style={{ flex: '1 1 0', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'flex-end', gap: 6, height: '100%' }}>
            <div style={{ width: '100%', maxWidth: 28, borderRadius: '6px 6px 2px 2px', height: Math.max(4, Math.round((d.opens / max) * 100)), background: last ? 'var(--primary)' : 'var(--primary-border)' }} />
            <span style={{ fontSize: 11, fontWeight: 600, color: 'var(--text)' }}>{weekday}</span>
          </div>
        )
      })}
    </div>
  )
}

const h2: CSSProperties = { margin: 0, fontSize: 19, fontWeight: 800, letterSpacing: '-0.02em' }
const muted: CSSProperties = { fontSize: 13.5, color: 'var(--text-muted)' }
const followRowStyle: CSSProperties = {
  display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '12px 16px', padding: '14px 0', borderTop: '1px solid var(--border)',
}

function panelStyle(flex: string): CSSProperties {
  return {
    flex,
    minWidth: 0,
    background: 'var(--panel)',
    border: '1px solid var(--border)',
    borderRadius: 'var(--r-xl)',
    boxShadow: 'var(--sh-sm)',
    padding: '22px 24px',
  }
}
