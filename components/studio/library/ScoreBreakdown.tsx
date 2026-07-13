'use client'

import type { TFunction } from 'i18next'
import type { CertifiedScore } from '@/lib/studio/org-library-score'
import StarRatingInput from './StarRatingInput'

// The featured card's "CERTIFIED SCORE 4.8" panel: one bar per component
// (peer rating / reuse / viewer engagement) plus the rate-it prompt.

function Bar({ fraction }: { fraction: number }) {
  return (
    <span className="block h-[5px] rounded-full overflow-hidden" style={{ background: 'var(--surface-hover)' }}>
      <span
        className="block h-full rounded-full"
        style={{ width: `${Math.round(Math.min(1, Math.max(0, fraction)) * 100)}%`, background: '#FA7A05' }}
      />
    </span>
  )
}

export default function ScoreBreakdown({
  score,
  orgMaxHubs,
  myRating,
  canRate,
  cannotRateTitle,
  t,
  onRate,
}: {
  score: CertifiedScore
  orgMaxHubs: number
  myRating: number | null
  canRate: boolean
  cannotRateTitle: string
  t: TFunction
  onRate: (stars: number) => void
}) {
  const reuseFraction =
    score.reuseHubs > 0 && orgMaxHubs > 0
      ? Math.log(1 + score.reuseHubs) / Math.log(1 + orgMaxHubs)
      : 0

  const rows: { label: string; fraction: number; value: string }[] = [
    {
      label: t('orgLibrary.score.peerRating'),
      fraction: (score.peer ?? 0) / 5,
      value: score.peer != null ? score.peer.toFixed(1) : '—',
    },
    {
      label: t('orgLibrary.score.reuse'),
      fraction: reuseFraction,
      value: t('orgLibrary.score.hubsUnit', { count: score.reuseHubs }),
    },
    {
      label: t('orgLibrary.score.viewerEngagement'),
      fraction: (score.engagementPct ?? 0) / 100,
      value: score.engagementPct != null ? `${Math.round(score.engagementPct)}%` : '—',
    },
  ]

  return (
    <div
      className="mt-0.5 px-3 py-2.5 rounded-lg flex flex-col gap-2"
      style={{ background: 'var(--surface)', border: '1px solid var(--border)' }}
    >
      <div className="flex items-baseline gap-2">
        <span className="text-[11px] font-extrabold uppercase tracking-[0.08em]" style={{ color: 'var(--text-dim)' }}>
          {t('orgLibrary.score.title')}
        </span>
        <div className="flex-1" />
        <span className="text-[15px] font-extrabold" style={{ fontFamily: 'var(--font-mono)', color: 'var(--primary-ink)' }}>
          {score.score != null ? score.score.toFixed(1) : '—'}
        </span>
      </div>
      {rows.map((r) => (
        <div key={r.label} className="grid items-center gap-2 text-[11.5px]" style={{ gridTemplateColumns: '110px 1fr 56px', color: 'var(--text-muted)' }}>
          <span>{r.label}</span>
          <Bar fraction={r.fraction} />
          <span className="text-right font-bold" style={{ fontFamily: 'var(--font-mono)' }}>{r.value}</span>
        </div>
      ))}
      <div className="flex items-center gap-2 pt-2 text-[11.5px]" style={{ borderTop: '1px solid var(--border)', color: 'var(--text-dim)' }}>
        <span>{t('orgLibrary.score.rateCta')}</span>
        <div className="flex-1" />
        <StarRatingInput value={myRating} disabled={!canRate} disabledTitle={cannotRateTitle} onRate={onRate} />
      </div>
    </div>
  )
}
