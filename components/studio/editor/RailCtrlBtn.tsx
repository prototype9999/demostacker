'use client'

import type { ReactNode } from 'react'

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
