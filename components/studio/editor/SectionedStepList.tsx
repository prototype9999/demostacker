'use client'

import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { DemoStep, SectionMeta } from '@/lib/studio/types'
import { groupSteps } from '@/lib/studio/sections'

// Left rail: step thumbnails grouped into collapsible, editor-only sections.
export default function SectionedStepList({
  steps,
  sections,
  activeIndex,
  onSelect,
  onReorder,
  onDelete,
  onAddSection,
  onRenameSection,
  onDeleteSection,
  onAssignStep,
}: {
  steps: DemoStep[]
  sections: SectionMeta[]
  activeIndex: number
  onSelect: (index: number) => void
  onReorder: (index: number, delta: number) => void
  onDelete: (index: number) => void
  onAddSection: () => void
  onRenameSection: (id: string, name: string) => void
  onDeleteSection: (id: string) => void
  onAssignStep: (index: number, sectionId: string | undefined) => void
}) {
  const { t } = useTranslation()
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set())
  const [renaming, setRenaming] = useState<string | null>(null)

  const groups = groupSteps(steps, sections)
  const toggle = (id: string) =>
    setCollapsed((prev) => {
      const next = new Set(prev)
      next.has(id) ? next.delete(id) : next.add(id)
      return next
    })

  return (
    <div className="flex flex-col h-full overflow-auto" style={{ borderRight: '1px solid var(--border)' }}>
      <div className="flex items-center justify-between p-3 pb-2">
        <h3 className="text-xs font-bold uppercase tracking-wide" style={{ color: 'var(--text-muted)' }}>
          {t('studio.steps')}
        </h3>
        <button onClick={onAddSection} className="text-xs font-medium" style={{ color: '#6366F1' }}>
          {t('studio.addSection')}
        </button>
      </div>

      <div className="flex flex-col gap-1 px-2 pb-3">
        {groups.map((group) => {
          const key = group.section?.id ?? '__ungrouped__'
          const isCollapsed = group.section ? collapsed.has(group.section.id) : false
          return (
            <div key={key} className="flex flex-col">
              {/* Section header */}
              <div
                className="flex items-center gap-1 px-1 py-1.5 rounded"
                style={{ color: 'var(--text-muted)' }}
              >
                {group.section ? (
                  <>
                    <button onClick={() => toggle(group.section!.id)} className="text-xs w-4">
                      {isCollapsed ? '▸' : '▾'}
                    </button>
                    {renaming === group.section.id ? (
                      <input
                        autoFocus
                        defaultValue={group.section.name}
                        onBlur={(e) => { onRenameSection(group.section!.id, e.target.value || group.section!.name); setRenaming(null) }}
                        onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur() }}
                        className="flex-1 px-1 py-0.5 rounded text-xs"
                        style={{ background: 'var(--bg)', color: 'var(--text)', border: '1px solid var(--border)' }}
                      />
                    ) : (
                      <button
                        onClick={() => setRenaming(group.section!.id)}
                        className="flex-1 text-left text-xs font-semibold truncate"
                        style={{ color: 'var(--text)' }}
                        title={t('studio.renameSection')}
                      >
                        {group.section.name}
                      </button>
                    )}
                    <span className="text-[10px]">{group.items.length}</span>
                    <button
                      onClick={() => onDeleteSection(group.section!.id)}
                      className="text-xs px-1"
                      title={t('studio.deleteSection')}
                    >
                      ✕
                    </button>
                  </>
                ) : (
                  <span className="flex-1 text-xs font-semibold pl-1" style={{ color: 'var(--text-muted)' }}>
                    {t('studio.ungrouped')}
                  </span>
                )}
              </div>

              {/* Thumbnails */}
              {!isCollapsed && (
                <div className="flex flex-col gap-2 pl-2">
                  {group.items.map(({ step, index }, posInGroup) => (
                    <div
                      key={step.id}
                      onClick={() => onSelect(index)}
                      className="relative rounded-lg overflow-hidden cursor-pointer group/thumb"
                      style={{ border: `2px solid ${index === activeIndex ? '#6366F1' : 'transparent'}` }}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={step.image_url} alt={`Step ${index + 1}`} className="w-full aspect-video object-cover" />
                      <span className="absolute top-1 left-1 text-[10px] font-bold text-white px-1.5 rounded" style={{ background: 'rgba(0,0,0,0.6)' }}>
                        {index + 1}
                      </span>

                      {/* Hover controls */}
                      <div className="absolute inset-x-0 bottom-0 flex justify-between items-center px-1 py-0.5 opacity-0 group-hover/thumb:opacity-100 transition-opacity" style={{ background: 'rgba(0,0,0,0.6)' }}>
                        <button onClick={(e) => { e.stopPropagation(); onReorder(index, -1) }} disabled={posInGroup === 0} className="text-white text-xs px-1 disabled:opacity-30">↑</button>
                        <select
                          value={group.section?.id ?? ''}
                          onClick={(e) => e.stopPropagation()}
                          onChange={(e) => onAssignStep(index, e.target.value || undefined)}
                          className="text-[10px] bg-transparent text-white outline-none max-w-[70px]"
                          title={t('studio.addStepHere')}
                        >
                          <option value="" style={{ color: '#000' }}>{t('studio.ungrouped')}</option>
                          {sections.map((s) => (
                            <option key={s.id} value={s.id} style={{ color: '#000' }}>{s.name}</option>
                          ))}
                        </select>
                        <button onClick={(e) => { e.stopPropagation(); onDelete(index) }} className="text-white text-xs px-1">✕</button>
                        <button onClick={(e) => { e.stopPropagation(); onReorder(index, 1) }} disabled={posInGroup === group.items.length - 1} className="text-white text-xs px-1 disabled:opacity-30">↓</button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}
