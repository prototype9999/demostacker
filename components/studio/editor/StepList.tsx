'use client'

import { useTranslation } from 'react-i18next'
import type { DemoStep } from '@/lib/studio/types'

// Vertical list of step thumbnails: select, reorder, delete.
export default function StepList({
  steps,
  activeIndex,
  onSelect,
  onReorder,
  onDelete,
}: {
  steps: DemoStep[]
  activeIndex: number
  onSelect: (index: number) => void
  onReorder: (index: number, delta: number) => void
  onDelete: (index: number) => void
}) {
  const { t } = useTranslation()

  return (
    <div className="flex flex-col gap-2 p-3 overflow-auto h-full" style={{ borderRight: '1px solid var(--border)' }}>
      <h3 className="text-xs font-bold uppercase tracking-wide mb-1" style={{ color: 'var(--text-muted)' }}>
        {t('studio.steps')}
      </h3>
      {steps.map((s, i) => (
        <div
          key={s.id}
          onClick={() => onSelect(i)}
          className="relative rounded-lg overflow-hidden cursor-pointer group"
          style={{ border: `2px solid ${i === activeIndex ? '#6366F1' : 'transparent'}` }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={s.image_url} alt={`Step ${i + 1}`} className="w-full aspect-video object-cover" />
          <span className="absolute top-1 left-1 text-[10px] font-bold text-white px-1.5 rounded" style={{ background: 'rgba(0,0,0,0.6)' }}>
            {i + 1}
          </span>
          <div className="absolute inset-x-0 bottom-0 flex justify-between px-1 py-0.5 opacity-0 group-hover:opacity-100 transition-opacity" style={{ background: 'rgba(0,0,0,0.6)' }}>
            <button onClick={(e) => { e.stopPropagation(); onReorder(i, -1) }} className="text-white text-xs px-1">↑</button>
            <button onClick={(e) => { e.stopPropagation(); onDelete(i) }} className="text-white text-xs px-1">✕</button>
            <button onClick={(e) => { e.stopPropagation(); onReorder(i, 1) }} className="text-white text-xs px-1">↓</button>
          </div>
        </div>
      ))}
    </div>
  )
}
