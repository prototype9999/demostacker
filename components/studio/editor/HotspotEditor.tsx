'use client'

import { useTranslation } from 'react-i18next'
import type { DemoStep, Hotspot } from '@/lib/studio/types'

// Edits the currently-selected hotspot (label + tooltip) or removes it.
export default function HotspotEditor({
  step,
  hotspotId,
  onChange,
  onSelect,
}: {
  step: DemoStep
  hotspotId: string
  onChange: (step: DemoStep) => void
  onSelect: (id: string | null) => void
}) {
  const { t } = useTranslation()
  const hotspot = step.hotspots.find((h) => h.id === hotspotId)
  if (!hotspot) return null

  const update = (patch: Partial<Hotspot>) => {
    onChange({
      ...step,
      hotspots: step.hotspots.map((h) => (h.id === hotspotId ? { ...h, ...patch } : h)),
    })
  }

  const remove = () => {
    onChange({ ...step, hotspots: step.hotspots.filter((h) => h.id !== hotspotId) })
    onSelect(null)
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between">
        <span className="text-xs font-bold uppercase tracking-wide" style={{ color: 'var(--text-muted)' }}>
          {t('studio.hotspot')}
        </span>
        <button onClick={remove} className="text-xs" style={{ color: '#dc2626' }}>
          {t('studio.removeHotspot')}
        </button>
      </div>
      <input
        value={hotspot.label ?? ''}
        onChange={(e) => update({ label: e.target.value })}
        placeholder={t('studio.hotspotLabel')}
        className="w-full px-2 py-1.5 rounded-md text-sm"
        style={{ background: 'var(--bg)', color: 'var(--text)', border: '1px solid var(--border)' }}
      />
      <textarea
        value={hotspot.tooltip ?? ''}
        onChange={(e) => update({ tooltip: e.target.value })}
        placeholder={t('studio.hotspotTooltip')}
        rows={3}
        className="w-full px-2 py-1.5 rounded-md text-sm resize-none"
        style={{ background: 'var(--bg)', color: 'var(--text)', border: '1px solid var(--border)' }}
      />
    </div>
  )
}
