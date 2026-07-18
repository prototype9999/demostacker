'use client'

import { forwardRef } from 'react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import type { SectionMeta } from '@/lib/studio/types'
import Menu, { type MenuEntry } from '@/components/ui/Menu'

/**
 * Control button overlaid on step-rail thumbnails (duplicate / delete / menu).
 * Shared by the Standard and Video Mix step rails so both use the same design.
 * forwardRef + prop spread so it can be a Radix menu trigger (asChild).
 */
const RailCtrlBtn = forwardRef<HTMLButtonElement, {
  onClick?: (e: React.MouseEvent) => void
  title: string
  danger?: boolean
  disabled?: boolean
  children: ReactNode
} & React.ButtonHTMLAttributes<HTMLButtonElement>>(function RailCtrlBtn(
  { onClick, title, danger, disabled, children, className, style, ...rest }, ref,
) {
  return (
    <button
      ref={ref}
      {...rest}
      onClick={onClick}
      title={title}
      disabled={disabled}
      className={`grid place-items-center rounded-md disabled:opacity-30 ${className ?? ''}`}
      style={{ width: 26, height: 26, color: danger ? '#dc2626' : 'var(--text)', background: 'rgba(255,255,255,0.94)', border: '1px solid var(--border)', boxShadow: '0 1px 3px rgba(0,0,0,0.25)', ...style }}
    >
      {children}
    </button>
  )
})
export default RailCtrlBtn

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

const UpIcon = () => <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 19V5M5 12l7-7 7 7" /></svg>
const DownIcon = () => <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 5v14M5 12l7 7 7-7" /></svg>
const AutoplayIcon = () => <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="9" /><path d="M10 8.5v7l5.5-3.5z" fill="currentColor" stroke="none" /></svg>
const NoteIcon = () => <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z" /><path d="M14 3v6h6" /></svg>

/**
 * The hover control set for a step-rail card, shared by the Standard and Video
 * Mix rails: a "⋯" options menu (move, section, duplicate, autoplay, delete)
 * at the top-left next to the number badge, plus quick duplicate/delete
 * buttons at the bottom-right. Mount inside the card's relative thumbnail
 * container. `hoverClass` is the card's group-hover visibility class (a full
 * literal like "group-hover/thumb:opacity-100" so Tailwind can see it at the
 * call site).
 */
export function RailStepControls({
  hoverClass, canUp, canDown, onMoveUp, onMoveDown, sections, sectionId, onAssign, onDuplicate, onAutoplay, autoplaySub, onDelete,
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
  onAutoplay: () => void
  /** Current autoplay state shown under the menu item (e.g. "On · 2s"). */
  autoplaySub: string
  onDelete: () => void
}) {
  const { t } = useTranslation()

  const entries: MenuEntry[] = [
    { icon: <UpIcon />, label: t('studio.moveLeft'), onSelect: onMoveUp, disabled: !canUp },
    { icon: <DownIcon />, label: t('studio.moveRight'), onSelect: onMoveDown, disabled: !canDown },
    ...(sections.length > 0
      ? ([
          { separator: true },
          { heading: t('studio.addStepHere') },
          { label: t('studio.ungrouped'), onSelect: () => onAssign(undefined), checked: !sectionId },
          ...sections.map((s) => ({ label: s.name, onSelect: () => onAssign(s.id), checked: sectionId === s.id })),
        ] as MenuEntry[])
      : []),
    { separator: true },
    { icon: <DuplicateIcon />, label: t('studio.duplicate'), onSelect: onDuplicate },
    { icon: <AutoplayIcon />, label: t('studio.stepAutoplay'), sub: autoplaySub, onSelect: onAutoplay },
    { icon: <NoteIcon />, label: t('studio.presenterNotes'), soon: true, onSelect: () => {} },
    { separator: true },
    { icon: <TrashIcon />, label: t('studio.delete'), onSelect: onDelete, danger: true, shortcut: '⌫' },
  ]

  return (
    <>
      {/* ⋯ options menu, next to the number badge. Visibility lives on the
          trigger itself so an open menu keeps its anchor visible after the
          pointer leaves the card. */}
      <span className="absolute z-20" style={{ left: 30, top: 6 }}>
        <Menu
          align="start"
          items={entries}
          trigger={
            <RailCtrlBtn onClick={(e) => e.stopPropagation()} title={t('studio.stepMenuTitle')} className={`opacity-0 transition-opacity data-[state=open]:opacity-100 ${hoverClass}`}>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><circle cx="5" cy="12" r="1.8" /><circle cx="12" cy="12" r="1.8" /><circle cx="19" cy="12" r="1.8" /></svg>
            </RailCtrlBtn>
          }
        />
      </span>
      {/* quick actions */}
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
