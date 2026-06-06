'use client'

import { useTranslation } from 'react-i18next'
import type { DemoStep, StepElement, ElementCard } from '@/lib/studio/types'

// Edits the currently-selected on-screen element. Switches on element.type so
// future element types (label / modal / media) can add their own fields.
export default function ElementInspector({
  step,
  elementId,
  onChange,
  onSelect,
}: {
  step: DemoStep
  elementId: string
  onChange: (step: DemoStep) => void
  onSelect: (id: string | null) => void
}) {
  const { t } = useTranslation()
  const element = step.hotspots.find((h) => h.id === elementId)
  if (!element) return null

  const update = (patch: Partial<StepElement>) => {
    onChange({
      ...step,
      hotspots: step.hotspots.map((h) => (h.id === elementId ? { ...h, ...patch } as StepElement : h)),
    })
  }
  const updateCard = (patch: Partial<ElementCard>) => {
    update({ card: { ...(element.card ?? {}), ...patch } })
  }
  const remove = () => {
    onChange({ ...step, hotspots: step.hotspots.filter((h) => h.id !== elementId) })
    onSelect(null)
  }

  const inputCls = 'w-full px-2 py-1.5 rounded-md text-sm'
  const inputStyle = { background: 'var(--bg)', color: 'var(--text)', border: '1px solid var(--border)' }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <span className="text-xs font-bold uppercase tracking-wide" style={{ color: 'var(--text-muted)' }}>
          {t('studio.element')}
        </span>
        <button onClick={remove} className="text-xs" style={{ color: '#dc2626' }}>
          {t('studio.removeElement')}
        </button>
      </div>

      {/* Beacon label */}
      <input
        value={element.label ?? ''}
        onChange={(e) => update({ label: e.target.value })}
        placeholder={t('studio.hotspotLabel')}
        className={inputCls}
        style={inputStyle}
      />

      {/* Callout card */}
      {!element.card ? (
        <button
          onClick={() => updateCard({ showNext: true })}
          className="px-3 py-2 rounded-md text-sm font-medium text-left"
          style={{ background: 'var(--bg)', color: '#6366F1', border: '1px dashed var(--border)' }}
        >
          + {t('studio.card')}
        </button>
      ) : (
        <div className="flex flex-col gap-2 p-2 rounded-lg" style={{ border: '1px solid var(--border)' }}>
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wide" style={{ color: 'var(--text-muted)' }}>
              {t('studio.card')}
            </span>
            <button onClick={() => update({ card: undefined })} className="text-xs" style={{ color: 'var(--text-muted)' }}>
              ✕
            </button>
          </div>
          <input
            value={element.card.title ?? ''}
            onChange={(e) => updateCard({ title: e.target.value })}
            placeholder={t('studio.cardTitle')}
            className={inputCls}
            style={inputStyle}
          />
          <textarea
            value={element.card.body ?? ''}
            onChange={(e) => updateCard({ body: e.target.value })}
            placeholder={t('studio.cardBody')}
            rows={3}
            className={`${inputCls} resize-none`}
            style={inputStyle}
          />
          <Toggle
            label={t('studio.showNextButton')}
            checked={element.card.showNext ?? false}
            onChange={(v) => updateCard({ showNext: v })}
          />
        </div>
      )}

      <Toggle
        label={t('studio.clickToAdvance')}
        checked={element.clickAdvance ?? false}
        onChange={(v) => update({ clickAdvance: v })}
      />
    </div>
  )
}

function Toggle({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <button
      onClick={() => onChange(!checked)}
      className="flex items-center justify-between px-1 py-1 text-sm"
      style={{ color: 'var(--text)' }}
    >
      <span>{label}</span>
      <span className="w-9 h-5 rounded-full relative transition-colors" style={{ background: checked ? '#6366F1' : 'var(--border)' }}>
        <span className="absolute top-0.5 w-4 h-4 rounded-full bg-white transition-all" style={{ left: checked ? '18px' : '2px' }} />
      </span>
    </button>
  )
}
