'use client'

import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { supabase } from '@/lib/supabase'
import { useStudioAuth } from '@/components/studio/StudioAuthGate'
import type { ShareDetail, ShareEventMeta, ShareVisit, ViewerSummary, VisitReplay } from '@/lib/studio/share-types'
import { formatClock, getViewerReplay } from '@/lib/studio/analytics-service'
import EngagementRing from './EngagementRing'
import ReplayPlayer from './ReplayPlayer'
import VisitTimeline, { buildTimeline, entryDotColor } from './VisitTimeline'
import { Avatar, UpLabel } from './ui'
import { useFmtDate } from './format'

/** Prettify an IANA timezone into a coarse location: "Europe/Stockholm" → "Stockholm · Europe". */
function tzLabel(tz?: string): string | null {
  if (!tz) return null
  const parts = tz.split('/')
  if (parts.length < 2) return tz
  return `${parts[parts.length - 1].replace(/_/g, ' ')} · ${parts[0].replace(/_/g, ' ')}`
}

function referrerLabel(referrer: string | undefined, t: (k: string) => string): string {
  if (!referrer) return t('share.cameFromDirect')
  try {
    return new URL(referrer).hostname
  } catch {
    return referrer
  }
}

/**
 * Viewer session — the visit list, the step-by-step reconstruction of the
 * selected visit, and the "this visit" panel (engagement ring, facts, mini
 * timeline, book-a-call CTA).
 */
export default function ViewerSessionView({
  detail,
  viewer,
  visits,
  onBack,
}: {
  detail: ShareDetail
  viewer: ViewerSummary
  visits: ShareVisit[]
  onBack: () => void
}) {
  const { t } = useTranslation()
  const { user } = useStudioAuth()
  const fmtDate = useFmtDate()
  const [selectedIdx, setSelectedIdx] = useState(() => Math.max(visits.length - 1, 0))
  const visit = visits[Math.min(selectedIdx, visits.length - 1)] ?? null

  const isInvite = detail.share.audience === 'invite'
  const entries = useMemo(() => (visit ? buildTimeline(visit, isInvite, t) : []), [visit, isInvite, t])

  // Load this viewer's replay tracks (cursor/scroll/clicks) lazily per viewer.
  const [replays, setReplays] = useState<VisitReplay[] | null>(null)
  useEffect(() => {
    setReplays(null)
    if (!supabase || !user) return
    const sessionIds = Array.from(
      new Set(visits.flatMap((v) => v.events.map((e) => e.session_id).filter(Boolean))),
    ) as string[]
    let live = true
    getViewerReplay(supabase, user, detail.share.id, detail.share, visits, sessionIds)
      .then((r) => { if (live) setReplays(r) })
      .catch(() => { if (live) setReplays([]) })
    return () => { live = false }
  }, [detail.share, user, viewer.key, visits])

  const visitReplay = replays?.find((r) => r.visitIndex === visit?.index) ?? null

  // Client context: the latest open/return meta this viewer produced.
  const meta: ShareEventMeta = useMemo(() => {
    for (let i = visits.length - 1; i >= 0; i--) {
      for (let j = visits[i].events.length - 1; j >= 0; j--) {
        const e = visits[i].events[j]
        if ((e.event_type === 'open' || e.event_type === 'return') && e.meta) return e.meta
      }
    }
    return {}
  }, [visits])

  const downloadsInVisit = visit ? visit.events.filter((e) => e.event_type === 'download').length : 0
  const identifiedVia = isInvite
    ? t('share.viaInviteLink')
    : visit?.events.some((e) => e.event_type === 'lead_capture')
      ? t('share.viaBoothForm')
      : viewer.email || viewer.name
        ? t('share.viaEmailGate')
        : '—'

  // "Top X%" among this share's viewers.
  const topPct = useMemo(() => {
    const total = detail.viewers.length
    if (total < 2) return null
    const higher = detail.viewers.filter((v) => v.score > viewer.score).length
    return Math.max(1, Math.round(((higher + 1) / total) * 100))
  }, [detail.viewers, viewer.score])

  const bookingUrl = detail.share.brand_snapshot?.booking_url

  const facts: { label: string; value: string }[] = [
    { label: t('share.factFirstAccess'), value: fmtDate(viewer.firstOpenAt, true) },
    { label: t('share.factIdentifiedVia'), value: identifiedVia },
    { label: t('share.factDevice'), value: meta.device ?? '—' },
    { label: t('share.factLocation'), value: tzLabel(meta.tz) ?? '—' },
    { label: t('share.factCameFrom'), value: referrerLabel(meta.referrer, t) },
    { label: t('share.factDownloads'), value: String(downloadsInVisit) },
  ]

  return (
    <>
      <button
        onClick={onBack}
        style={{
          display: 'inline-flex', alignItems: 'center', gap: 7, fontSize: 13, fontWeight: 700,
          color: 'var(--text)', padding: '9px 14px', borderRadius: 'var(--r-md)',
          border: '1px solid var(--border)', background: 'var(--panel)', cursor: 'pointer', marginBottom: 14,
        }}
      >
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m15 18-6-6 6-6" /></svg>
        <span className="truncate" style={{ maxWidth: 240 }}>{detail.share.title}</span>
      </button>

      {/* Viewer header */}
      <div className="flex items-center gap-3.5 mb-5">
        <Avatar viewerKey={viewer.key} name={viewer.name} email={viewer.email} size={38} />
        <div style={{ minWidth: 0 }}>
          <h1 className="truncate" style={{ margin: 0, fontSize: 21, fontWeight: 800, letterSpacing: '-0.03em', color: viewer.identified ? undefined : 'var(--text-muted)' }}>
            {viewer.name || viewer.email || t('share.anonymousViewer')}
          </h1>
          <div className="truncate" style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>
            {viewer.name && viewer.email ? `${viewer.email} · ` : ''}
            {t('share.firstOpenedOn', { date: fmtDate(viewer.firstOpenAt, true) })} · {t('share.visits', { count: viewer.visits })}
          </div>
        </div>
      </div>

      <div className="grid gap-4 items-start lg:grid-cols-[260px_minmax(0,1fr)_290px]">
        {/* Visit list */}
        <div className="flex flex-col gap-2.5">
          <div className="flex items-center gap-2">
            <h2 style={{ margin: 0, fontSize: 15, fontWeight: 800, letterSpacing: '-0.02em' }}>{t('share.visitsTitle')}</h2>
            <span
              style={{
                display: 'inline-flex', fontSize: 11, fontWeight: 800, padding: '3px 10px',
                borderRadius: 'var(--r-pill)', background: 'var(--surface-hover)', color: 'var(--text-muted)',
              }}
            >
              {visits.length}
            </span>
          </div>
          {[...visits].reverse().map((v) => {
            const on = visit != null && v.index === visit.index
            return (
              <button
                key={v.index}
                onClick={() => setSelectedIdx(v.index - 1)}
                className="flex items-center gap-2.5 text-left"
                style={{
                  padding: '11px 12px', borderRadius: 'var(--r-lg)', cursor: 'pointer',
                  border: `1px solid ${on ? 'var(--primary-border)' : 'var(--border)'}`,
                  background: on ? 'var(--primary-softer)' : 'var(--panel)',
                  boxShadow: on ? 'var(--sh-md)' : undefined,
                }}
              >
                <span
                  className="mono"
                  style={{
                    width: 30, height: 30, borderRadius: 999, flexShrink: 0, display: 'grid', placeItems: 'center',
                    fontSize: 12, fontWeight: 800,
                    background: on ? 'var(--primary)' : 'var(--surface-hover)',
                    color: on ? '#fff' : 'var(--text-muted)',
                  }}
                >
                  {v.index}
                </span>
                <span style={{ flex: 1, minWidth: 0 }}>
                  <b style={{ fontSize: 13, display: 'block' }}>{fmtDate(v.startedAt, true)}</b>
                  <span className="truncate" style={{ display: 'block', fontSize: 11.5, color: 'var(--text-dim)', marginTop: 1 }}>
                    {v.index === 1
                      ? t('share.firstVisitMeta', { duration: formatClock(v.durationMs) })
                      : t('share.durationTopics', { duration: formatClock(v.durationMs), count: Math.max(v.topics.length, v.itemsViewed.length) })}
                  </span>
                </span>
                <span className="mono" style={{ fontSize: 12, fontWeight: 800, color: on ? 'var(--primary-ink)' : 'var(--text-muted)' }}>{v.score}</span>
              </button>
            )
          })}
        </div>

        {/* Replay + step-by-step (middle column) */}
        <div className="flex flex-col gap-4">
          <div>
            <div className="flex items-center gap-2.5 mb-2 flex-wrap">
              <h2 style={{ margin: 0, fontSize: 17, fontWeight: 800, letterSpacing: '-0.02em' }}>
                {t('share.replayTitle', { n: visit?.index ?? 1 })}
              </h2>
              <div className="flex-1" />
              <span
                style={{
                  display: 'inline-flex', fontSize: 11, fontWeight: 800, padding: '3px 10px',
                  borderRadius: 'var(--r-pill)', background: 'var(--primary-soft)', color: 'var(--primary-ink)',
                }}
              >
                {t('share.replayBeta')}
              </span>
            </div>
            {replays == null ? (
              <div style={{ height: 180, display: 'grid', placeItems: 'center', color: 'var(--text-muted)', fontSize: 13, border: '1px solid var(--border)', borderRadius: 'var(--r-lg)', background: 'var(--panel)' }}>
                {t('common.loading')}
              </div>
            ) : visitReplay ? (
              <ReplayPlayer replay={visitReplay} snapshot={detail.share.hub_snapshot ?? null} shareTitle={detail.share.title} />
            ) : (
              <div style={{ padding: 20, color: 'var(--text-muted)', fontSize: 13, border: '1px dashed var(--border)', borderRadius: 'var(--r-lg)' }}>
                {t('share.replayNoData')}
              </div>
            )}
          </div>

          <div style={{ background: 'var(--panel)', border: '1px solid var(--border)', borderRadius: 'var(--r-lg)', boxShadow: 'var(--sh-sm)', padding: '18px 22px' }}>
            <h2 style={{ margin: '0 0 6px', fontSize: 15, fontWeight: 800, letterSpacing: '-0.02em' }}>
              {t('share.stepByStepTitle', { n: visit?.index ?? 1 })}
            </h2>
            <VisitTimeline entries={entries} />
          </div>
        </div>

        {/* This visit */}
        <div style={{ background: 'var(--panel)', border: '1px solid var(--border)', borderRadius: 'var(--r-lg)', boxShadow: 'var(--sh-sm)', padding: 18 }}>
          <UpLabel>{t('share.thisVisit')}</UpLabel>
          <div className="flex items-center gap-3" style={{ margin: '13px 0 14px' }}>
            <EngagementRing score={visit?.score ?? viewer.score} />
            <div style={{ lineHeight: 1.35 }}>
              <div style={{ fontSize: 13, fontWeight: 700 }}>{t('share.engagementScore')}</div>
              {topPct != null && (
                <div style={{ fontSize: 11.5, color: 'var(--text-dim)', marginTop: 1 }}>{t('share.topPercentile', { pct: topPct })}</div>
              )}
            </div>
          </div>
          <div style={{ height: 1, background: 'var(--border)', marginBottom: 6 }} />
          {facts.map((f) => (
            <div key={f.label} className="flex justify-between gap-2.5" style={{ fontSize: 12.5, padding: '6px 0' }}>
              <span style={{ color: 'var(--text-muted)', fontWeight: 600 }}>{f.label}</span>
              <span className="truncate" style={{ fontWeight: 700, textAlign: 'right' }}>{f.value}</span>
            </div>
          ))}
          <div style={{ height: 1, background: 'var(--border)', margin: '6px 0 2px' }} />
          <div style={{ padding: '8px 0 4px' }}>
            <UpLabel>{t('share.timelineTitle')}</UpLabel>
          </div>
          <div style={{ position: 'relative', display: 'flex', flexDirection: 'column' }}>
            <div style={{ position: 'absolute', left: 6, top: 8, bottom: 8, width: 2, background: 'var(--border)' }} />
            {entries.map((entry, i) => (
              <div key={i} className="flex gap-2.5" style={{ padding: '7px 0' }}>
                <span
                  style={{
                    width: 14, height: 14, borderRadius: '50%', border: '3px solid var(--panel)', zIndex: 1,
                    marginTop: 2, flexShrink: 0, background: entryDotColor(entry.kind),
                  }}
                />
                <div style={{ minWidth: 0 }}>
                  <span className="mono" style={{ fontSize: 11, color: 'var(--text-dim)' }}>{formatClock(entry.offsetMs)}</span>
                  <div className="truncate" style={{ fontSize: 13, fontWeight: 600, color: entry.kind === 'left' ? 'var(--text-muted)' : undefined }}>
                    {entry.text}
                  </div>
                </div>
              </div>
            ))}
          </div>
          {bookingUrl && (
            <>
              <div style={{ height: 1, background: 'var(--border)', margin: '6px 0 12px' }} />
              <button
                onClick={() => window.open(bookingUrl, '_blank', 'noopener')}
                style={{
                  display: 'flex', width: '100%', justifyContent: 'center', fontSize: 12.5, fontWeight: 700,
                  color: 'var(--primary-ink)', background: 'var(--primary-soft)', padding: '8px 14px',
                  borderRadius: 'var(--r-md)', border: 'none', cursor: 'pointer',
                }}
              >
                {viewer.name ? t('share.bookCallWith', { name: viewer.name.split(/\s+/)[0] }) : t('share.actionBookCall')}
              </button>
            </>
          )}
        </div>
      </div>
    </>
  )
}
