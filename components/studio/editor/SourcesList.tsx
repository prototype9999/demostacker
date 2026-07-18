'use client'

import { useTranslation } from 'react-i18next'
import type { DemoAsset } from '@/lib/studio/types'
import { fmt } from '@/lib/studio/clip-ops'

/**
 * The SOURCES rail block: header with "+ Add source" and the demo's source
 * recordings. Shared by the Video Mix and Standard editors — clicking a source
 * opens the editor's source capture view. Mount above the steps scroll area.
 */
export default function SourcesList({
  assets,
  activeAssetId,
  active,
  onSelect,
  onAdd,
}: {
  assets: DemoAsset[]
  activeAssetId: string | null
  /** Whether the source view is currently showing (drives selected styling). */
  active: boolean
  onSelect: (id: string) => void
  onAdd: () => void
}) {
  const { t } = useTranslation()
  return (
    <div style={{ borderBottom: '1px solid var(--border)' }}>
      <div className="flex items-center px-4 pt-4 pb-3">
        <span style={{ fontSize: 11, fontWeight: 800, letterSpacing: '0.06em', textTransform: 'uppercase', color: 'var(--text-dim)' }}>
          {t('studio.vmSources')}
        </span>
        <div className="flex-1" />
        <button onClick={onAdd} className="text-xs font-bold" style={{ color: 'var(--primary)' }}>
          + {t('studio.vmAddSource')}
        </button>
      </div>
      <div className="px-3.5 pb-3.5 flex flex-col gap-2" style={{ maxHeight: 188, overflowY: 'auto' }}>
        {assets.length === 0 ? (
          <p className="text-xs px-1" style={{ color: 'var(--text-muted)' }}>{t('studio.vmNoSources')}</p>
        ) : (
          assets.map((a) => {
            const sel = active && a.id === activeAssetId
            return (
              <button
                key={a.id}
                onClick={() => onSelect(a.id)}
                className="shrink-0 flex items-center gap-2.5 text-left rounded-xl px-2.5 py-2"
                style={{ background: 'var(--panel)', border: `1.5px solid ${sel ? 'var(--primary)' : 'var(--border)'}`, boxShadow: sel ? 'var(--sh-sm)' : 'none' }}
              >
                <span className="grid place-items-center shrink-0" style={{ width: 30, height: 30, borderRadius: 8, background: 'var(--primary-soft)', color: 'var(--primary-ink)' }}>
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M7 4v16M17 4v16M3 9h4M3 15h4M17 9h4M17 15h4" /></svg>
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-xs font-bold">{a.name || t('studio.vmSourceN', { n: 1 })}</span>
                  <span className="block font-mono" style={{ fontSize: 10.5, color: 'var(--text-dim)' }}>{fmt(a.duration ?? 0)}</span>
                </span>
              </button>
            )
          })
        )}
      </div>
    </div>
  )
}
