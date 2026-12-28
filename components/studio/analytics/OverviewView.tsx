'use client'

import { useTranslation } from 'react-i18next'
import type { AnalyticsRange, FollowUpStatus, ShareAnalytics, ShareAnalyticsRow } from '@/lib/studio/share-types'
import { formatWatch } from '@/lib/studio/share-service'
import { formatClock } from '@/lib/studio/analytics-service'
import { Toggle } from '@/components/org-admin/ui'
import SegmentedNav from '@/components/ui/SegmentedNav'
import Menu from '@/components/ui/Menu'
import { AvatarStack, Chevron, GateChip, KpiCard, Notice, StatusChip } from './ui'
import { exportOverviewCsv } from './exports'
import { gateLabels, kindLabel, useFmtDate } from './format'

const GRID = 'minmax(0,2fr) 190px 170px 130px 105px 60px 70px'

/**
 * Analytics overview — KPI cards, the follow-up queue and the all-shares table
 * (avatar stacks, first opens, watch time, status, per-share alert toggle).
 */
export default function OverviewView({
  data,
  range,
  onRangeChange,
  onOpenShare,
  onNudge,
  onBookCall,
  onCopyLink,
  copiedId,
  onRevoke,
  onToggleAlert,
  onExported,
}: {
  data: ShareAnalytics
  range: AnalyticsRange
  onRangeChange: (r: AnalyticsRange) => void
  onOpenShare: (id: string) => void
  onNudge: (row: ShareAnalyticsRow) => void
  onBookCall: (row: ShareAnalyticsRow) => void
  onCopyLink: (row: ShareAnalyticsRow) => void
  copiedId: string | null
  onRevoke: (row: ShareAnalyticsRow) => void
  onToggleAlert: (row: ShareAnalyticsRow, on: boolean) => void
  onExported: () => void
}) {
  const { t } = useTranslation()
  const fmtDate = useFmtDate()
  const { kpis, rows } = data
  const queue = rows.filter((r) => r.status === 'hot' || r.status === 'stalled' || r.status === 'engaged')
  const liveCount = rows.filter((r) => r.share.status === 'active').length

  const statusLabel = (s: FollowUpStatus) =>
    s === 'hot' ? t('share.statusHot') : s === 'engaged' ? t('share.statusEngaged') : s === 'stalled' ? t('share.statusStalled') : t('share.statusNew')

  return (
    <>
      {/* Header */}
      <div className="flex flex-wrap items-end gap-4 mb-6">
        <div>
          <span
            style={{
              display: 'block', marginBottom: 7, fontSize: 11, fontWeight: 800,
              letterSpacing: '0.1em', textTransform: 'uppercase', color: 'var(--text-dim)',
            }}
          >
            {t('share.analyticsEyebrow')}
          </span>
          <h1 style={{ margin: 0, fontSize: 29, fontWeight: 800, letterSpacing: '-0.03em' }}>{t('share.analyticsHeadline')}</h1>
          <p style={{ margin: '7px 0 0', color: 'var(--text-muted)', fontSize: 15 }}>{t('share.analyticsSub')}</p>
        </div>
        <div className="flex-1" />
        <SegmentedNav
          size="sm"
          activeKey={range}
          items={[
            { key: '7d', label: t('share.range7d'), onSelect: () => onRangeChange('7d') },
            { key: '30d', label: t('share.range30d'), onSelect: () => onRangeChange('30d') },
            { key: 'all', label: t('share.rangeAll'), onSelect: () => onRangeChange('all') },
          ]}
        />
      </div>

      {rows.length === 0 ? (
        <Notice>{t('share.noShares')}</Notice>
      ) : (
        <>
          {/* KPI cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-7">
            <KpiCard
              label={t('share.kpiActive')}
              value={String(kpis.activeShares)}
              delta={kpis.activeSharesDelta > 0 ? `▲ ${kpis.activeSharesDelta}` : undefined}
              note={kpis.activeSharesDelta > 0 ? t('share.kpiActiveNew') : t('share.kpiActiveNote')}
            />
            <KpiCard
              label={t('share.kpiViewers')}
              value={String(kpis.uniqueViewers)}
              note={t('share.kpiViewersSplit', { identified: kpis.identifiedViewers, anon: kpis.anonViewers })}
            />
            <KpiCard
              label={t('share.kpiFirstOpens')}
              value={String(kpis.firstOpens)}
              delta={kpis.firstOpensDelta > 0 ? `▲ ${kpis.firstOpensDelta}` : kpis.firstOpensDelta < 0 ? `▼ ${Math.abs(kpis.firstOpensDelta)}` : undefined}
              note={t('share.kpiFirstOpensNote', { count: kpis.alertsSent })}
            />
            <KpiCard
              label={t('share.kpiAvgVisit')}
              value={formatClock(kpis.avgVisitMs)}
              mono
              delta={
                kpis.avgVisitDeltaMs > 999 ? `▲ ${formatClock(kpis.avgVisitDeltaMs)}`
                : kpis.avgVisitDeltaMs < -999 ? `▼ ${formatClock(Math.abs(kpis.avgVisitDeltaMs))}`
                : undefined
              }
              note={t('share.kpiVsPrevious')}
            />
          </div>

          {/* Follow-up queue */}
          {queue.length > 0 && (
            <section className="mb-7">
              <h2 style={{ margin: '0 0 13px', fontSize: 17, fontWeight: 800, letterSpacing: '-0.02em' }}>{t('share.needsAttention')}</h2>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {queue.map((row) => {
                  const isStalled = row.status === 'stalled'
                  const canBook = !!row.share.brand_snapshot?.booking_url
                  const reason =
                    row.status === 'hot'
                      ? (row.completionPct > 0
                        ? t('share.reasonHot', { pct: row.completionPct })
                        : t('share.reasonHotWatch', { watch: formatWatch(row.totalWatchMs) }))
                    : isStalled ? (row.opens === 0 ? t('share.reasonUnopened') : t('share.reasonStalled'))
                    : t('share.reasonEngaged')
                  const actionDisabled = isStalled ? row.share.audience !== 'invite' : !canBook
                  return (
                    <div
                      key={row.share.id}
                      role="button"
                      tabIndex={0}
                      onClick={() => onOpenShare(row.share.id)}
                      onKeyDown={(e) => e.key === 'Enter' && onOpenShare(row.share.id)}
                      style={{
                        background: 'var(--panel)', border: '1px solid var(--border)', borderRadius: 'var(--r-lg)',
                        boxShadow: 'var(--sh-sm)', padding: '16px 18px', cursor: 'pointer',
                      }}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <b className="truncate" style={{ fontSize: 15 }}>{row.share.title}</b>
                        <StatusChip status={row.status} label={statusLabel(row.status)} />
                      </div>
                      <p style={{ margin: '8px 0 0', fontSize: 13, color: 'var(--text-muted)' }}>{reason}</p>
                      <button
                        disabled={actionDisabled}
                        onClick={(e) => {
                          e.stopPropagation()
                          if (isStalled) onNudge(row)
                          else onBookCall(row)
                        }}
                        style={{
                          display: 'inline-flex', marginTop: 12, fontSize: 12.5, fontWeight: 700,
                          color: 'var(--primary-ink)', background: 'var(--primary-soft)', padding: '8px 14px',
                          borderRadius: 'var(--r-md)', border: 'none', cursor: actionDisabled ? 'default' : 'pointer',
                          opacity: actionDisabled ? 0.5 : 1,
                        }}
                      >
                        {isStalled ? t('share.actionNudge') : t('share.actionBookCall')}
                      </button>
                    </div>
                  )
                })}
              </div>
            </section>
          )}

          {/* All shares */}
          <section>
            <div className="flex items-center gap-2.5 mb-3 flex-wrap">
              <h2 style={{ margin: 0, fontSize: 17, fontWeight: 800, letterSpacing: '-0.02em' }}>{t('share.allShares')}</h2>
              <span
                style={{
                  display: 'inline-flex', fontSize: 11, fontWeight: 800, padding: '3px 10px',
                  borderRadius: 'var(--r-pill)', background: 'var(--surface-hover)', color: 'var(--text-muted)',
                }}
              >
                {t('share.liveCount', { count: liveCount })}
              </span>
              <div className="flex-1" />
              <span className="hidden md:inline" style={{ fontSize: 12, color: 'var(--text-dim)' }}>{t('share.openShareDetail')}</span>
              <button
                onClick={() => {
                  exportOverviewCsv(rows)
                  onExported()
                }}
                style={{
                  display: 'inline-flex', alignItems: 'center', gap: 7, fontSize: 13, fontWeight: 700,
                  color: 'var(--text)', padding: '8px 13px', borderRadius: 'var(--r-md)',
                  border: '1px solid var(--border)', background: 'var(--panel)', cursor: 'pointer',
                }}
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                  <polyline points="7 10 12 15 17 10" />
                  <line x1="12" y1="15" x2="12" y2="3" />
                </svg>
                {t('share.exportOverviewCsv')}
              </button>
            </div>

            <div className="overflow-x-auto" style={{ background: 'var(--panel)', border: '1px solid var(--border)', borderRadius: 'var(--r-lg)', boxShadow: 'var(--sh-sm)' }}>
              <div style={{ minWidth: 900 }}>
                <div
                  style={{
                    display: 'grid', gridTemplateColumns: GRID, alignItems: 'center', gap: 14,
                    padding: '11px 18px', fontSize: 11, fontWeight: 800, letterSpacing: '0.06em',
                    textTransform: 'uppercase', color: 'var(--text-dim)', borderBottom: '1px solid var(--border)',
                  }}
                >
                  <span>{t('share.colShare')}</span>
                  <span>{t('share.colViewers')}</span>
                  <span>{t('share.colFirstOpened')}</span>
                  <span>{t('share.colWatch')}</span>
                  <span>{t('share.colStatus')}</span>
                  <span>{t('share.colAlerts')}</span>
                  <span />
                </div>
                {rows.map((row, i) => {
                  const gate = (row.share.gate_mode ?? (row.share.require_email ? 'email' : 'none')) as 'none' | 'email' | 'name_email'
                  const hasViewers = row.namedViewers.length + row.anonViewers > 0
                  return (
                    <div
                      key={row.share.id}
                      role="button"
                      tabIndex={0}
                      onClick={() => onOpenShare(row.share.id)}
                      onKeyDown={(e) => e.key === 'Enter' && onOpenShare(row.share.id)}
                      className="analytics-row"
                      style={{
                        display: 'grid', gridTemplateColumns: GRID, alignItems: 'center', gap: 14,
                        padding: '14px 18px', cursor: 'pointer',
                        borderBottom: i === rows.length - 1 ? 'none' : '1px solid var(--border)',
                        opacity: row.share.status === 'revoked' ? 0.55 : 1,
                      }}
                    >
                      <div style={{ minWidth: 0 }}>
                        <div className="truncate" style={{ fontSize: 14, fontWeight: 700, letterSpacing: '-0.01em' }}>{row.share.title}</div>
                        <div className="truncate" style={{ fontSize: 11.5, color: 'var(--text-dim)', marginTop: 1 }}>
                          {kindLabel(row.share.target_kind, t)} · {gateLabels(t)[gate]}
                          {row.recipientLabel ? ` · ${row.recipientLabel}` : ''}
                        </div>
                      </div>
                      <div className="flex items-center" style={{ minWidth: 0 }}>
                        {hasViewers ? (
                          <>
                            <AvatarStack named={row.namedViewers} anonCount={row.anonViewers} />
                            {row.namedViewers.length > 0 && (
                              <span className="truncate" style={{ fontSize: 12, color: 'var(--text-muted)', marginLeft: 8 }}>
                                {t('share.viewersNamed', { count: row.namedViewers.length })}
                              </span>
                            )}
                          </>
                        ) : (
                          <span style={{ fontSize: 12, color: 'var(--text-dim)' }}>{t('share.noViewersYet')}</span>
                        )}
                      </div>
                      <div>
                        {row.firstOpenAt ? (
                          <>
                            <div style={{ fontSize: 13, fontWeight: 700 }}>{fmtDate(row.firstOpenAt, true)}</div>
                            {row.firstOpenBy && <div className="truncate" style={{ fontSize: 11.5, color: 'var(--text-dim)', marginTop: 1 }}>{row.firstOpenBy}</div>}
                          </>
                        ) : (
                          <>
                            <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-dim)' }}>{t('share.notOpened')}</div>
                            <div style={{ fontSize: 11.5, color: 'var(--text-dim)', marginTop: 1 }}>{t('share.sentOn', { date: fmtDate(row.share.created_at) })}</div>
                          </>
                        )}
                      </div>
                      <div>
                        <div className="mono" style={{ fontSize: 13, fontWeight: 700, color: row.avgWatchMs ? undefined : 'var(--text-dim)' }}>
                          {row.avgWatchMs ? t('share.avgShort', { time: formatWatch(row.avgWatchMs) }) : '—'}
                        </div>
                        {row.visitsCount > 0 && (
                          <div style={{ fontSize: 11.5, color: 'var(--text-dim)', marginTop: 1 }}>{t('share.visits', { count: row.visitsCount })}</div>
                        )}
                      </div>
                      <span><StatusChip status={row.status} label={statusLabel(row.status)} /></span>
                      <span onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
                        <Toggle
                          checked={row.notifyOnFirstOpen}
                          onChange={(on) => onToggleAlert(row, on)}
                          ariaLabel={t('share.alertsToggleAria', { title: row.share.title })}
                        />
                      </span>
                      <span className="flex items-center justify-end gap-1" onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
                        <Menu
                          trigger={
                            <button
                              aria-label={t('share.colActions')}
                              style={{ display: 'grid', placeItems: 'center', width: 28, height: 28, border: 'none', background: 'none', color: 'var(--text-muted)', cursor: 'pointer', borderRadius: 8 }}
                            >
                              <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor"><circle cx="5" cy="12" r="1.8" /><circle cx="12" cy="12" r="1.8" /><circle cx="19" cy="12" r="1.8" /></svg>
                            </button>
                          }
                          items={[
                            { label: copiedId === row.share.id ? t('share.copied') : t('share.copyLink'), onSelect: () => onCopyLink(row) },
                            { label: t('share.revoke'), onSelect: () => onRevoke(row), danger: true },
                          ]}
                        />
                        <Chevron />
                      </span>
                    </div>
                  )
                })}
              </div>
            </div>
          </section>
        </>
      )}
    </>
  )
}
