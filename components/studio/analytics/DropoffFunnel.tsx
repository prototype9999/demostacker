'use client'

import { useTranslation } from 'react-i18next'
import type { FunnelStage } from '@/lib/studio/share-types'
import { UpLabel } from './ui'

const MAX_MID_STAGES = 5

/**
 * "Drop-off by topic" — horizontal bars from Opened (100%) through the share's
 * topics/items to Completed. Caps use i18n labels; middle stages carry the
 * topic/item names from the snapshot.
 */
export default function DropoffFunnel({ stages }: { stages: FunnelStage[] }) {
  const { t } = useTranslation()
  const caps = (s: FunnelStage) =>
    s.kind === 'opened' ? t('share.funnelOpened') : s.kind === 'completed' ? t('share.funnelCompleted') : s.label
  const mids = stages.filter((s) => s.kind === 'stage').slice(0, MAX_MID_STAGES)
  const shown = [
    ...stages.filter((s) => s.kind === 'opened'),
    ...mids,
    ...stages.filter((s) => s.kind === 'completed'),
  ]

  return (
    <div style={{ background: 'var(--panel)', border: '1px solid var(--border)', borderRadius: 'var(--r-lg)', boxShadow: 'var(--sh-sm)', padding: 18 }}>
      <UpLabel>{t('share.funnelTitle')}</UpLabel>
      {shown.length === 0 ? (
        <p style={{ margin: '14px 0 0', fontSize: 13, color: 'var(--text-muted)' }}>{t('share.funnelEmpty')}</p>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 14 }}>
          {shown.map((s, i) => {
            const last = s.kind === 'completed'
            const cool = s.pct < 50
            return (
              <div key={`${s.kind}-${s.label}-${i}`}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5, marginBottom: 5 }}>
                  <span className="truncate" style={{ fontWeight: s.kind === 'opened' ? 800 : 600, color: last ? 'var(--text-muted)' : undefined, maxWidth: '75%' }}>
                    {caps(s)}
                  </span>
                  <span className="mono" style={{ color: 'var(--text-muted)' }}>{s.pct}%</span>
                </div>
                <div
                  style={{
                    height: 11, borderRadius: 6,
                    width: `${Math.max(s.pct, 2)}%`,
                    background: cool ? 'var(--teal)' : 'var(--primary)',
                    opacity: s.kind === 'opened' ? 1 : Math.max(0.4, 1 - i * 0.14),
                  }}
                />
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
