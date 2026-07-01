'use client'

import { useTranslation } from 'react-i18next'
import type { ReactNode } from 'react'

export interface AddStepMenuItem {
  icon: ReactNode
  title: string
  sub: string
  onClick?: () => void
  /** Renders the item greyed with a "SOON" badge (not yet available). */
  soon?: boolean
  /** Greyed + non-interactive, without the SOON badge (e.g. needs a source first). */
  disabled?: boolean
}

export interface AddStepMenuSection {
  /** Optional small caps header above the group (e.g. "Record"). */
  label?: string
  items: AddStepMenuItem[]
}

/**
 * The floating "Add step" menu panel, shared by the Standard step list and the
 * Video Mix editor. It positions itself above its trigger, so the nearest
 * positioned ancestor must be `relative`. Rendered only while open.
 */
export default function AddStepMenu({
  sections,
  onClose,
}: {
  sections: AddStepMenuSection[]
  onClose: () => void
}) {
  return (
    <>
      <div className="fixed inset-0" style={{ zIndex: 50 }} onClick={onClose} />
      <div
        className="absolute left-3 right-3 bottom-full mb-2 p-1.5 rounded-xl"
        style={{ background: 'var(--panel)', border: '1px solid var(--panel-border)', boxShadow: 'var(--sh-lg)', zIndex: 60 }}
      >
        {sections.map((section, si) => (
          <div key={si}>
            {section.label && (
              <div className="px-2.5 pt-2 pb-1 text-[10px] font-bold uppercase tracking-wide" style={{ color: 'var(--text-dim)' }}>
                {section.label}
              </div>
            )}
            {section.items.map((item, ii) => (
              <AddMenuItem key={ii} {...item} />
            ))}
          </div>
        ))}
      </div>
    </>
  )
}

export function AddMenuItem({ icon, title, sub, onClick, soon, disabled }: AddStepMenuItem) {
  const { t } = useTranslation()
  const off = soon || disabled
  return (
    <button
      onClick={off ? undefined : onClick}
      disabled={off}
      className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-left transition-colors disabled:opacity-55"
      onMouseEnter={(e) => { if (!off) e.currentTarget.style.background = 'var(--surface)' }}
      onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent' }}
    >
      <span className="shrink-0 w-7 h-7 rounded-md grid place-items-center" style={{ background: 'var(--surface)', color: 'var(--text)' }}>{icon}</span>
      <span className="flex-1 min-w-0">
        <span className="block text-[12.5px] font-semibold truncate" style={{ color: 'var(--text)' }}>{title}</span>
        <span className="block text-[10.5px] truncate" style={{ color: 'var(--text-muted)' }}>{sub}</span>
      </span>
      {soon && (
        <span className="text-[9px] font-bold uppercase tracking-wide px-1.5 py-0.5 rounded-full shrink-0" style={{ background: 'var(--surface)', color: 'var(--text-dim)', border: '1px solid var(--border)' }}>
          {t('studio.soon')}
        </span>
      )}
    </button>
  )
}
