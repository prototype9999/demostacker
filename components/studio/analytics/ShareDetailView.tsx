'use client'

import { useTranslation } from 'react-i18next'
import type { ShareDetail } from '@/lib/studio/share-types'
import { formatWatch, shareLink } from '@/lib/studio/share-service'
import { formatClock } from '@/lib/studio/analytics-service'
import { Toggle } from '@/components/org-admin/ui'
import AttentionList from './AttentionList'
import DropoffFunnel from './DropoffFunnel'
import ExportMenu from './ExportMenu'
import { Avatar, Chevron, GateChip, KpiCard, Notice } from './ui'
import { gateLabels, kindLabel, useFmtDate, useTimeAgo } from './format'

const GRID = 'minmax(0,1.7fr) 180px 100px 60px 90px minmax(0,1fr) 24px'

/**
 * Share detail — KPIs, content-by-attention ranking, drop-off funnel and the
 * viewers table (each row drills into the viewer session view).
 */
export default function ShareDetailView({
  detail,
  onBack,
  onOpenViewer,
  onToggleAlert,
  onCopyLink,
  copied,
  onExported,
}: {
  detail: ShareDetail
  onBack: () => void
  onOpenViewer: (key: string) => void
  onToggleAlert: (on: boolean) => void
  onCopyLink: () => void
  copied: boolean
  onExported: () => void
}) {
  const { t } = useTranslation()
  const fmtDate = useFmtDate()
  const timeAgo = useTimeAgo()
  const { share, viewers } = detail
  const gate = (share.gate_mode ?? (share.require_email ? 'email' : 'none')) as 'none' | 'email' | 'name_email'
  const url = shareLink(share.slug || share.share_token)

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
        {t('share.backToAnalytics')}
      </button>

      {/* Header */}
      <div className="flex flex-wrap items-center gap-3.5 mb-5">
        <div style={{ minWidth: 0 }}>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="truncate" style={{ margin: 0, fontSize: 24, fontWeight: 800, letterSpacing: '-0.03em' }}>{share.title}</h1>
            <GateChip mode={gate} labels={gateLabels(t)} />
          </div>
          <div className="flex items-center gap-2 mt-2 flex-wrap">
            <button
              onClick={onCopyLink}
              title={t('share.copyLink')}
              className="mono truncate"
              style={{
                fontSize: 12, color: 'var(--text-muted)', background: 'none', border: 'none',
                cursor: 'pointer', padding: 0, maxWidth: 340, textAlign: 'left',
              }}
            >
              {copied ? t('share.copied') : url.replace(/^https?:\/\//, '')}
            </button>
            <span style={{ fontSize: 12, color: 'var(--text-dim)' }}>
              · {kindLabel(share.target_kind, t)} · {t('share.sharedOn', { date: fmtDate(share.created_at) })}
            </span>
          </div>
        </div>
        <div className="flex-1" />
        <label className="flex items-center gap-2" style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-muted)', cursor: 'pointer' }}>
          {t('share.alertFirstOpen')}
          <Toggle
            checked={share.notify_on_first_open ?? true}
            onChange={onToggleAlert}
            ariaLabel={t('share.alertsToggleAria', { title: share.title })}
          />
        </label>
        <ExportMenu detail={detail} onExported={onExported} />
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-5">
        <KpiCard
          label={t('share.detailKpiViewers')}
          value={String(viewers.length)}
          note={t('share.kpiViewersSplit', { identified: detail.identifiedCount, anon: detail.anonCount })}
        />
        <KpiCard
          label={t('share.detailKpiVisits')}
          value={String(detail.visitsCount)}
          delta={detail.visitsDeltaPct > 0 ? `▲ ${detail.visitsDeltaPct}%` : detail.visitsDeltaPct < 0 ? `▼ ${Math.abs(detail.visitsDeltaPct)}%` : undefined}
          note={detail.visitsDeltaPct !== 0 ? t('share.kpiVsPrevious') : undefined}
        />
        <KpiCard label={t('share.detailKpiAvgVisit')} value={formatClock(detail.avgVisitMs)} mono />
        <KpiCard label={t('share.detailKpiCompletion')} value={`${detail.completionPct}%`} note={t('share.completionNote')} />
      </div>

      {/* Attention + funnel */}
      <div className="grid gap-4 items-start mb-7 lg:grid-cols-[minmax(0,1fr)_340px]">
        <AttentionList items={detail.attention} />
        <DropoffFunnel stages={detail.funnel} />
      </div>

      {/* Viewers */}
      <div className="flex items-center gap-2.5 mb-3">
        <h2 style={{ margin: 0, fontSize: 17, fontWeight: 800, letterSpacing: '-0.02em' }}>{t('share.viewersTitle')}</h2>
        <span
          style={{
            display: 'inline-flex', fontSize: 11, fontWeight: 800, padding: '3px 10px',
            borderRadius: 'var(--r-pill)', background: 'var(--surface-hover)', color: 'var(--text-muted)',
          }}
        >
          {viewers.length}
        </span>
        <div className="flex-1" />
        {gate !== 'none' && <span className="hidden md:inline" style={{ fontSize: 12, color: 'var(--text-dim)' }}>{t('share.viewersGateHint')}</span>}
      </div>

      {viewers.length === 0 ? (
        <Notice>{t('share.noViewers')}</Notice>
      ) : (
        <div className="overflow-x-auto" style={{ background: 'var(--panel)', border: '1px solid var(--border)', borderRadius: 'var(--r-lg)', boxShadow: 'var(--sh-sm)' }}>
          <div style={{ minWidth: 860 }}>
            <div
              style={{
                display: 'grid', gridTemplateColumns: GRID, alignItems: 'center', gap: 14,
                padding: '11px 18px', fontSize: 11, fontWeight: 800, letterSpacing: '0.06em',
                textTransform: 'uppercase', color: 'var(--text-dim)', borderBottom: '1px solid var(--border)',
              }}
            >
              <span>{t('share.colViewer')}</span>
              <span>{t('share.colFirstOpened')}</span>
              <span>{t('share.colLastSeen')}</span>
              <span>{t('share.colVisits')}</span>
              <span>{t('share.colTotalTime')}</span>
              <span>{t('share.colTopContent')}</span>
              <span />
            </div>
            {viewers.map((v, i) => (
              <div
                key={v.key}
                role="button"
                tabIndex={0}
                onClick={() => onOpenViewer(v.key)}
                onKeyDown={(e) => e.key === 'Enter' && onOpenViewer(v.key)}
                style={{
                  display: 'grid', gridTemplateColumns: GRID, alignItems: 'center', gap: 14,
                  padding: '14px 18px', cursor: 'pointer',
                  borderBottom: i === viewers.length - 1 ? 'none' : '1px solid var(--border)',
                }}
              >
                <div className="flex items-center gap-2.5" style={{ minWidth: 0 }}>
                  <Avatar viewerKey={v.key} name={v.name} email={v.email} />
                  <div style={{ minWidth: 0 }}>
                    <div className="truncate" style={{ fontSize: 14, fontWeight: 700, letterSpacing: '-0.01em', color: v.identified ? undefined : 'var(--text-muted)' }}>
                      {v.name || v.email || t('share.anonymousViewer')}
                    </div>
                    <div className="truncate" style={{ fontSize: 11.5, color: 'var(--text-dim)', marginTop: 1 }}>
                      {v.identified ? (v.name && v.email ? v.email : '') : t('share.anonymousForwarded')}
                    </div>
                  </div>
                </div>
                <div>
                  <div style={{ fontSize: 13, fontWeight: 700 }}>{fmtDate(v.firstOpenAt, true)}</div>
                  <div style={{ fontSize: 11.5, marginTop: 1, color: v.alertSent ? 'var(--green)' : 'var(--text-dim)' }}>
                    {v.alertSent ? t('share.alertSentNote') : v.gateSkipped ? t('share.gateSkippedNote') : ''}
                  </div>
                </div>
                <span style={{ fontSize: 13, color: 'var(--text-muted)' }}>{timeAgo(v.lastSeenAt)}</span>
                <span className="mono" style={{ fontSize: 13, fontWeight: 700 }}>{v.visits}</span>
                <span className="mono" style={{ fontSize: 13, fontWeight: 700 }}>{formatClock(v.totalWatchMs)}</span>
                <span className="truncate" style={{ fontSize: 13, fontWeight: 600, color: v.topItem ? undefined : 'var(--text-dim)' }}>
                  {v.topItem?.title ?? t('share.openedOnly')}
                </span>
                <Chevron />
              </div>
            ))}
          </div>
        </div>
      )}
    </>
  )
}
