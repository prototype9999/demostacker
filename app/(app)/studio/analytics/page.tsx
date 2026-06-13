'use client'

import { useEffect, useState, useCallback } from 'react'
import { useTranslation } from 'react-i18next'
import { supabase } from '@/lib/supabase'
import { useStudioAuth } from '@/components/studio/StudioAuthGate'
import { getShareAnalytics, formatWatch } from '@/lib/studio/share-service'
import type { AnalyticsRange, ShareAnalytics, ShareAnalyticsRow, FollowUpStatus } from '@/lib/studio/share-types'

const STATUS_STYLE: Record<FollowUpStatus, { bg: string; fg: string }> = {
  hot: { bg: 'rgba(244,63,94,0.14)', fg: '#e11d48' },
  engaged: { bg: 'rgba(20,184,166,0.14)', fg: '#0d9488' },
  stalled: { bg: 'rgba(245,158,11,0.16)', fg: '#b45309' },
  none: { bg: 'var(--bg)', fg: 'var(--text-muted)' },
}

export default function AnalyticsPage() {
  const { t, i18n } = useTranslation()
  const { user, online } = useStudioAuth()
  const [range, setRange] = useState<AnalyticsRange>('7d')
  const [data, setData] = useState<ShareAnalytics | null>(null)
  const [loading, setLoading] = useState(true)

  const refresh = useCallback(() => {
    if (!supabase || !user) {
      setLoading(false)
      return
    }
    setLoading(true)
    getShareAnalytics(supabase, user, range)
      .then(setData)
      .catch(() => setData(null))
      .finally(() => setLoading(false))
  }, [user, range])

  useEffect(refresh, [refresh])

  const fmtDate = (iso?: string | null) => {
    if (!iso) return '—'
    try {
      return new Date(iso).toLocaleDateString(i18n.language, { month: 'short', day: 'numeric' })
    } catch {
      return '—'
    }
  }
  const fmtDelta = (n: number, unit = '') => (n > 0 ? `+${n}${unit}` : n < 0 ? `${n}${unit}` : `±0${unit}`)

  const statusLabel = (s: FollowUpStatus) =>
    s === 'hot' ? t('share.statusHot') : s === 'engaged' ? t('share.statusEngaged') : s === 'stalled' ? t('share.statusStalled') : ''

  const queue = (data?.rows ?? []).filter((r) => r.status === 'hot' || r.status === 'stalled' || r.status === 'engaged')

  return (
    <div className="p-6 max-w-6xl mx-auto" style={{ color: 'var(--text)' }}>
      <div className="flex items-start justify-between mb-6 flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-bold">{t('share.analyticsTitle')}</h1>
          <p className="text-sm mt-1" style={{ color: 'var(--text-muted)' }}>{t('share.analyticsDesc')}</p>
        </div>
        <div className="flex gap-1 p-1 rounded-lg" style={{ background: 'var(--surface)', border: '1px solid var(--border)' }}>
          {(['7d', '30d', 'all'] as const).map((r) => (
            <button
              key={r}
              onClick={() => setRange(r)}
              className="px-3 py-1.5 rounded-md text-xs font-medium"
              style={{ background: range === r ? '#FA7A05' : 'transparent', color: range === r ? '#fff' : 'var(--text-muted)' }}
            >
              {r === '7d' ? t('share.range7d') : r === '30d' ? t('share.range30d') : t('share.rangeAll')}
            </button>
          ))}
        </div>
      </div>

      {!online ? (
        <Notice>{t('studio.offlineNotice')}</Notice>
      ) : loading ? (
        <p style={{ color: 'var(--text-muted)' }}>{t('common.loading')}</p>
      ) : !data || data.rows.length === 0 ? (
        <Notice>{t('share.noShares')}</Notice>
      ) : (
        <>
          {/* KPI cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
            <Kpi label={t('share.kpiActive')} value={String(data.kpis.activeShares)} delta={fmtDelta(data.kpis.activeSharesDelta)} note={t('share.kpiActiveNote')} />
            <Kpi label={t('share.kpiOpenRate')} value={`${data.kpis.openRatePct}%`} delta={fmtDelta(data.kpis.openRateDeltaPts, ' pts')} />
            <Kpi label={t('share.kpiWatch')} value={formatWatch(data.kpis.avgWatchMs)} delta={data.kpis.avgWatchDeltaMs ? fmtDelta(Math.round(data.kpis.avgWatchDeltaMs / 1000), 's') : '±0'} />
            <Kpi label={t('share.kpiFollowUp')} value={String(data.kpis.needFollowUp)} note={t('share.kpiFollowUpNote', { unopened: data.kpis.unopened, stalled: data.kpis.stalled })} />
          </div>

          {/* Follow-up queue */}
          {queue.length > 0 && (
            <section className="mb-8">
              <h2 className="text-base font-bold mb-3">{t('share.needsAttention')}</h2>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {queue.map((row) => (
                  <QueueCard key={row.share.id} row={row} statusLabel={statusLabel(row.status)} fmtWatch={formatWatch}
                    reason={
                      row.status === 'hot' ? t('share.reasonHot', { pct: row.completionPct })
                      : row.status === 'stalled' ? (row.opens === 0 ? t('share.reasonUnopened') : t('share.reasonStalled'))
                      : t('share.reasonEngaged')
                    }
                    action={row.status === 'stalled' ? t('share.actionNudge') : t('share.actionBookCall')}
                  />
                ))}
              </div>
            </section>
          )}

          {/* All shares table */}
          <section>
            <h2 className="text-base font-bold mb-3">{t('share.allShares')}</h2>
            <div className="rounded-xl overflow-hidden overflow-x-auto" style={{ border: '1px solid var(--border)' }}>
              <table className="w-full text-sm" style={{ borderCollapse: 'collapse' }}>
                <thead>
                  <tr style={{ background: 'var(--surface)', color: 'var(--text-muted)' }}>
                    <Th>{t('share.colShare')}</Th>
                    <Th>{t('share.colOpens')}</Th>
                    <Th>{t('share.colWatch')}</Th>
                    <Th>{t('share.colEngagement')}</Th>
                    <Th>{t('share.colStatus')}</Th>
                    <Th>{t('share.colSent')}</Th>
                  </tr>
                </thead>
                <tbody>
                  {data.rows.map((row) => {
                    const isInvite = row.share.audience === 'invite'
                    return (
                      <tr key={row.share.id} style={{ borderTop: '1px solid var(--border)' }}>
                        <td className="px-3 py-3">
                          <div className="font-medium truncate max-w-[220px]">{row.share.title}</div>
                          <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
                            {row.recipientLabel ?? t('share.publicLink')}
                          </div>
                        </td>
                        <td className="px-3 py-3 whitespace-nowrap">
                          {isInvite
                            ? t('share.opensOfTotal', { opened: row.opens, total: row.recipientsTotal })
                            : t('share.views', { count: row.views })}
                        </td>
                        <td className="px-3 py-3 whitespace-nowrap">
                          <div>{formatWatch(row.avgWatchMs)}</div>
                          <div className="text-xs" style={{ color: 'var(--text-muted)' }}>{t('share.totalWatch', { time: formatWatch(row.totalWatchMs) })}</div>
                        </td>
                        <td className="px-3 py-3 whitespace-nowrap">{row.completionPct}%</td>
                        <td className="px-3 py-3"><StatusPill status={row.status} label={statusLabel(row.status) || t('share.statusNew')} /></td>
                        <td className="px-3 py-3 whitespace-nowrap" style={{ color: 'var(--text-muted)' }}>{fmtDate(row.share.created_at)}</td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </div>
  )
}

function Kpi({ label, value, delta, note }: { label: string; value: string; delta?: string; note?: string }) {
  return (
    <div className="rounded-xl p-4" style={{ background: 'var(--surface)', border: '1px solid var(--border)' }}>
      <div className="text-xs font-medium" style={{ color: 'var(--text-muted)' }}>{label}</div>
      <div className="flex items-end gap-2 mt-1">
        <span className="text-2xl font-bold">{value}</span>
        {delta && <span className="text-xs mb-1" style={{ color: delta.startsWith('+') ? '#16a34a' : delta.startsWith('-') ? '#dc2626' : 'var(--text-dim)' }}>{delta}</span>}
      </div>
      {note && <div className="text-xs mt-1" style={{ color: 'var(--text-dim)' }}>{note}</div>}
    </div>
  )
}

function QueueCard({
  row, statusLabel, reason, action,
}: {
  row: ShareAnalyticsRow
  statusLabel: string
  reason: string
  action: string
  fmtWatch: (ms: number) => string
}) {
  return (
    <div className="rounded-xl p-4" style={{ background: 'var(--surface)', border: '1px solid var(--border)' }}>
      <div className="flex items-center justify-between mb-1">
        <span className="text-xs font-semibold truncate" style={{ color: 'var(--text-muted)' }}>{row.recipientLabel ?? row.share.title}</span>
        <StatusPill status={row.status} label={statusLabel} />
      </div>
      <div className="font-semibold leading-snug mb-1 truncate">{row.share.title}</div>
      <p className="text-xs mb-3" style={{ color: 'var(--text-muted)' }}>{reason}</p>
      <button className="px-3 py-1.5 rounded-md text-xs font-semibold text-white" style={{ background: '#FA7A05' }}>{action}</button>
    </div>
  )
}

function StatusPill({ status, label }: { status: FollowUpStatus; label: string }) {
  const s = STATUS_STYLE[status]
  return (
    <span className="text-[11px] font-bold px-2 py-0.5 rounded-full whitespace-nowrap" style={{ background: s.bg, color: s.fg }}>
      {label}
    </span>
  )
}

function Th({ children }: { children: React.ReactNode }) {
  return <th className="px-3 py-2.5 text-left text-xs font-semibold">{children}</th>
}

function Notice({ children }: { children: React.ReactNode }) {
  return (
    <div className="rounded-xl p-10 text-center text-sm" style={{ border: '1px dashed var(--border)', color: 'var(--text-muted)' }}>
      {children}
    </div>
  )
}
