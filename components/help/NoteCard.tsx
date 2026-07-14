'use client'

import type { ReactNode } from 'react'

export default function NoteCard({ tone, children }: { tone: 'default' | 'warn'; children: ReactNode }) {
  const warn = tone === 'warn'
  return (
    <div
      role="note"
      style={{
        display: 'flex',
        gap: 11,
        alignItems: 'flex-start',
        background: warn ? 'var(--help-warn-soft)' : 'var(--primary-softer)',
        border: `1px solid ${warn ? 'var(--help-warn-border)' : 'var(--primary-border)'}`,
        borderRadius: 'var(--r-md)',
        padding: '13px 16px',
        margin: '18px 0',
      }}
    >
      <span aria-hidden style={{ color: warn ? 'var(--help-warn-ink)' : 'var(--primary-ink)', flexShrink: 0, marginTop: 1 }}>
        {warn ? (
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
            <line x1="12" y1="9" x2="12" y2="13" />
            <line x1="12" y1="17" x2="12.01" y2="17" />
          </svg>
        ) : (
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="12" cy="12" r="10" />
            <line x1="12" y1="16" x2="12" y2="12" />
            <line x1="12" y1="8" x2="12.01" y2="8" />
          </svg>
        )}
      </span>
      <div style={{ fontSize: 14, lineHeight: 1.6, color: 'var(--text)' }}>{children}</div>
    </div>
  )
}
