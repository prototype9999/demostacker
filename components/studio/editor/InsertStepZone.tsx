'use client'

import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

/**
 * Slim hover zone between step cards: reveals a centered "+" pill that inserts
 * a step at that exact position (same menu as the Add-step button). It is
 * `relative`, so an AddStepMenu rendered as `children` anchors right above it.
 */
export default function InsertStepZone({
  onClick,
  children,
}: {
  onClick: () => void
  children?: ReactNode
}) {
  const { t } = useTranslation()
  return (
    <div className="group/insert relative shrink-0" style={{ height: 14, margin: '-5px 0', zIndex: 5 }}>
      {children}
      <button
        onClick={onClick}
        title={t('studio.insertStep')}
        aria-label={t('studio.insertStep')}
        className={`absolute inset-0 w-full flex items-center gap-1.5 transition-opacity ${children ? 'opacity-100' : 'opacity-0'} group-hover/insert:opacity-100 focus-visible:opacity-100`}
      >
        <span className="flex-1 h-px" style={{ background: 'var(--primary-border)' }} />
        <span
          className="grid place-items-center rounded-full font-bold"
          style={{ minWidth: 18, height: 18, padding: '0 5px', fontSize: 12, lineHeight: 1, background: 'var(--primary-soft)', color: 'var(--primary-ink)', border: '1px solid var(--primary-border)' }}
        >
          +
        </span>
        <span className="flex-1 h-px" style={{ background: 'var(--primary-border)' }} />
      </button>
    </div>
  )
}
