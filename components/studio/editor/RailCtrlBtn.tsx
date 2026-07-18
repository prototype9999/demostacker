'use client'

import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import type { SectionMeta } from '@/lib/studio/types'

/**
 * Control button overlaid on step-rail thumbnails (duplicate / delete / move).
 * Shared by the Standard and Video Mix step rails so both use the same design.
 */
export default function RailCtrlBtn({ onClick, title, danger, disabled, children }: {
  onClick: (e: React.MouseEvent) => void
  title: string
  danger?: boolean
  disabled?: boolean
  children: ReactNode
}) {
  return (
    <button
      onClick={onClick}
      title={title}
      disabled={disabled}
      className="grid place-items-center rounded-md disabled:opacity-30"
      style={{ width: 26, height: 26, color: danger ? '#dc2626' : 'var(--text)', background: 'rgba(255,255,255,0.94)', border: '1px solid var(--border)', boxShadow: '0 1px 3px rgba(0,0,0,0.25)' }}
    >
      {children}
    </button>
  )
}

export function DuplicateIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="9" y="9" width="11" height="11" rx="2" /><path d="M5 15V5a2 2 0 0 1 2-2h10" />
    </svg>
  )
}

export function TrashIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="3 6 5 6 21 6" /><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
    </svg>
  )
}

/**
 * The full hover control set for a step-rail card, shared by the Standard and
 * Video Mix rails so both always offer the same options in the same spots:
 * top-right = move earlier/later + move-to-section, bottom-right = duplicate +
 * delete. Mount inside the card's relative thumbnail container. `hoverClass` is
 * the card's group-hover visibility class (a full literal like
 * "group-hover/thumb:opacity-100" so Tailwind can see it at the call site).
 */
export function RailStepControls({
  hoverClass, canUp, canDown, onMoveUp, onMoveDown, sections, sectionId, onAssign, onDuplicate, onDelete,
}: {
  hoverClass: string
  canUp: boolean
  canDown: boolean
  onMoveUp: () => void
  onMoveDown: () => void
  sections: SectionMeta[]
  sectionId: string | undefined
  onAssign: (sectionId: string | undefined) => void
  onDuplicate: () => void
  onDelete: () => void
}) {
  const { t } = useTranslation()
  return (
    <>
      <span className={`absolute right-1.5 top-1.5 z-20 flex items-center gap-1 opacity-0 transition-opacity ${hoverClass}`}>
        <RailCtrlBtn disabled={!canUp} onClick={(e) => { e.stopPropagation(); onMoveUp() }} title={t('studio.moveLeft')}>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 19V5M5 12l7-7 7 7" /></svg>
        </RailCtrlBtn>
        <RailCtrlBtn disabled={!canDown} onClick={(e) => { e.stopPropagation(); onMoveDown() }} title={t('studio.moveRight')}>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 5v14M5 12l7 7 7-7" /></svg>
        </RailCtrlBtn>
        {sections.length > 0 && (
          <select
            value={sectionId ?? ''}
            onClick={(e) => e.stopPropagation()}
            onChange={(e) => onAssign(e.target.value || undefined)}
            className="text-[10px] rounded px-0.5 max-w-[64px]"
            style={{ background: 'rgba(255,255,255,0.94)', color: 'var(--text)', border: '1px solid var(--border)', height: 26 }}
            title={t('studio.addStepHere')}
          >
            <option value="">{t('studio.ungrouped')}</option>
            {sections.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        )}
      </span>
      <span className={`absolute right-1.5 bottom-1.5 z-20 flex items-center gap-1 opacity-0 transition-opacity ${hoverClass}`}>
        <RailCtrlBtn onClick={(e) => { e.stopPropagation(); onDuplicate() }} title={t('studio.duplicate')}>
          <DuplicateIcon />
        </RailCtrlBtn>
        <RailCtrlBtn onClick={(e) => { e.stopPropagation(); onDelete() }} title={t('studio.delete')} danger>
          <TrashIcon />
        </RailCtrlBtn>
      </span>
    </>
  )
}
