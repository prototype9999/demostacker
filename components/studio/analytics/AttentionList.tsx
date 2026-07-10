'use client'

import { useTranslation } from 'react-i18next'
import type { ItemAttention } from '@/lib/studio/share-types'
import { formatClock } from '@/lib/studio/analytics-service'

const MAX_ROWS = 8

/** The item's display name, falling back to "Step N" for legacy buckets. */
export function attentionTitle(item: ItemAttention, t: (k: string, o?: Record<string, unknown>) => string): string {
  if (item.title) return item.title
  if (item.stepIndex != null) return t('share.stepN', { n: item.stepIndex })
  return t('share.genericContent')
}

/**
 * "Content by attention" — the share's items ranked by watch time, each with a
 * cold→hot bar (heat = share of the top item's watch time) and the share of
 * viewers who saw it.
 */
export default function AttentionList({ items }: { items: ItemAttention[] }) {
  const { t } = useTranslation()
  const rows = items.slice(0, MAX_ROWS)

  return (
    <div style={{ background: 'var(--panel)', border: '1px solid var(--border)', borderRadius: 'var(--r-lg)', boxShadow: 'var(--sh-sm)', padding: '18px 20px' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 16 }}>
        <h2 style={{ margin: 0, fontSize: 17, fontWeight: 800, letterSpacing: '-0.02em' }}>{t('share.attentionTitle')}</h2>
        <div style={{ flex: 1 }} />
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 12, color: 'var(--text-muted)' }}>
          {t('share.attentionLegendCold')}
          <span style={{ width: 90, height: 8, borderRadius: 9, background: 'linear-gradient(90deg, var(--teal), var(--primary))' }} />
          {t('share.attentionLegendHot')}
        </span>
      </div>

      {rows.length === 0 && (
        <p style={{ margin: 0, fontSize: 13, color: 'var(--text-muted)' }}>{t('share.attentionEmpty')}</p>
      )}

      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        {rows.map((item, i) => {
          const hot = item.heat >= 0.66
          const warm = item.heat >= 0.33
          const fill = hot
            ? 'linear-gradient(90deg, var(--primary), var(--primary-strong))'
            : warm
              ? 'linear-gradient(90deg, var(--teal), var(--primary))'
              : 'linear-gradient(90deg, var(--teal), var(--teal))'
          const sub = [item.topic, item.kind].filter(Boolean).join(' · ')
          return (
            <div key={item.itemId ?? `step-${item.stepIndex}`} style={{ display: 'flex', alignItems: 'center', gap: 13, opacity: item.heat < 0.2 && i > 0 ? 0.82 : 1 }}>
              <span className="mono" style={{ fontSize: 13, fontWeight: 800, width: 14, color: i === 0 ? 'var(--primary-ink)' : 'var(--text-muted)' }}>
                {i + 1}
              </span>
              <span
                style={{
                  width: 54, height: 38, borderRadius: 8, flexShrink: 0, overflow: 'hidden',
                  border: '1px solid var(--border)',
                  background: item.thumbnailUrl
                    ? undefined
                    : 'repeating-linear-gradient(135deg, var(--surface-hover) 0 8px, var(--input-bg) 8px 16px)',
                }}
              >
                {item.thumbnailUrl && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={item.thumbnailUrl} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                )}
              </span>
              <div style={{ width: 160, flexShrink: 0, minWidth: 0 }}>
                <div className="truncate" style={{ fontSize: 14, fontWeight: 700 }}>{attentionTitle(item, t)}</div>
                {sub && <div className="truncate" style={{ fontSize: 11.5, color: 'var(--text-dim)', marginTop: 1 }}>{sub}</div>}
              </div>
              <div style={{ flex: 1, height: 13, borderRadius: 9, background: 'var(--surface-hover)', overflow: 'hidden' }}>
                <span style={{ display: 'block', height: '100%', borderRadius: 9, width: `${Math.max(Math.round(item.heat * 100), 3)}%`, background: fill }} />
              </div>
              <span className="mono" style={{ fontSize: 12.5, fontWeight: 700, width: 42, textAlign: 'right' }}>
                {formatClock(item.avgWatchMs)}
              </span>
              <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-muted)', width: 72, textAlign: 'right' }}>
                {t('share.pctSeen', { pct: item.pctSeen })}
              </span>
            </div>
          )
        })}
      </div>
    </div>
  )
}
