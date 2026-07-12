'use client'

import { useTranslation } from 'react-i18next'

/**
 * Intro / Outro rail card, shared by the Standard and Video Mix step lists.
 * The tone picks the split-colour icon tile: orange gradient for the intro,
 * navy for the outro. The eye toggle shows/hides the page in the demo.
 */
export default function PageCard({
  title, sub, tone, active, enabled, onToggle, onClick,
}: {
  title: string
  sub: string
  tone: 'intro' | 'outro'
  active: boolean
  enabled: boolean
  onToggle: () => void
  onClick: () => void
}) {
  const { t } = useTranslation()
  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onClick}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onClick() } }}
      className="relative flex items-center gap-2.5 p-2.5 rounded-xl text-left cursor-pointer transition-colors"
      style={{
        background: active ? 'var(--primary-soft)' : 'var(--bg)',
        border: `1px solid ${active ? 'var(--primary-border)' : 'var(--border)'}`,
        opacity: !enabled && !active ? 0.7 : 1,
      }}
      onMouseEnter={(e) => { if (!active) e.currentTarget.style.background = 'var(--surface)' }}
      onMouseLeave={(e) => { if (!active) e.currentTarget.style.background = 'var(--bg)' }}
    >
      <span
        className="shrink-0 w-9 h-7 rounded-md grid place-items-center text-white"
        style={{ background: tone === 'intro' ? 'linear-gradient(135deg,#FA7A05,#E86A00)' : 'linear-gradient(135deg,#14213D,#2b3d63)' }}
      >
        {tone === 'intro' ? (
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" /><path d="M9 22V12h6v10" /></svg>
        ) : (
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" /><path d="m16 17 5-5-5-5M21 12H9" /></svg>
        )}
      </span>
      <span className="flex-1 min-w-0 pr-6">
        <span className="block text-[12.5px] font-bold truncate" style={{ color: active ? 'var(--primary-ink)' : 'var(--text)' }}>{title}</span>
        <span className="block text-[11px] truncate" style={{ color: 'var(--text-muted)' }}>{sub}</span>
      </span>

      {/* Visibility (eye) toggle — show / hide this page in the demo. */}
      <button
        onClick={(e) => { e.stopPropagation(); onToggle() }}
        title={enabled ? t('studio.hideFromDemo') : t('studio.showInDemo')}
        aria-pressed={enabled}
        className="absolute top-1.5 right-1.5 w-6 h-6 grid place-items-center rounded-md transition-colors"
        style={{ color: enabled ? 'var(--primary-ink)' : 'var(--text-dim)' }}
        onMouseEnter={(e) => { e.currentTarget.style.background = 'var(--surface)' }}
        onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent' }}
      >
        {enabled ? (
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z" /><circle cx="12" cy="12" r="3" /></svg>
        ) : (
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M9.9 4.2A10.9 10.9 0 0 1 12 4c6.5 0 10 7 10 7a18.5 18.5 0 0 1-3 3.7M6.2 6.2A18.3 18.3 0 0 0 2 11s3.5 7 10 7a10.7 10.7 0 0 0 4.8-1.1" /><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2" /><path d="m2 2 20 20" /></svg>
        )}
      </button>
    </div>
  )
}
