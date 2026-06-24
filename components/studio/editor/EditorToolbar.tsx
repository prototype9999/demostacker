'use client'

import { useTranslation } from 'react-i18next'

export type EditorTool = 'select' | 'addHotspot'

// Vertical tool palette on the canvas's left edge. Reuses the Hub
// AnnotationToolbar's glass styling. Stateless — driven entirely by props.
export default function EditorToolbar({
  tool,
  onTool,
  zoomEnabled,
  onToggleZoom,
  canDelete,
  onDelete,
}: {
  tool: EditorTool
  onTool: (t: EditorTool) => void
  zoomEnabled: boolean
  onToggleZoom: () => void
  canDelete: boolean
  onDelete: () => void
}) {
  const { t } = useTranslation()

  return (
    <div
      className="flex flex-col items-center gap-1 p-1.5 rounded-xl self-start"
      style={{ background: 'var(--panel)', border: '1px solid var(--panel-border)', boxShadow: 'var(--sh-md)' }}
    >
      <ToolButton
        active={tool === 'select'}
        onClick={() => onTool('select')}
        title={t('studio.toolSelect')}
      >
        {/* cursor */}
        <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
          <path d="M4 2l7 18 2.5-7.5L21 10z" />
        </svg>
      </ToolButton>

      <ToolButton
        active={tool === 'addHotspot'}
        onClick={() => onTool('addHotspot')}
        title={t('studio.toolAddHotspot')}
      >
        {/* target */}
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <circle cx="12" cy="12" r="8" />
          <circle cx="12" cy="12" r="3" fill="currentColor" stroke="none" />
        </svg>
      </ToolButton>

      <div className="w-7 h-px my-0.5" style={{ background: 'var(--border)' }} />

      <ToolButton
        active={zoomEnabled}
        onClick={onToggleZoom}
        title={zoomEnabled ? t('studio.zoomEnabled') : t('studio.zoomDisabled')}
      >
        {/* magnifier */}
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
          <circle cx="11" cy="11" r="7" />
          <line x1="21" y1="21" x2="16.5" y2="16.5" />
          <line x1="11" y1="8" x2="11" y2="14" />
          <line x1="8" y1="11" x2="14" y2="11" />
        </svg>
      </ToolButton>

      <ToolButton
        active={false}
        disabled={!canDelete}
        onClick={onDelete}
        title={t('studio.toolDelete')}
        danger
      >
        {/* trash */}
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <polyline points="3 6 5 6 21 6" />
          <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
        </svg>
      </ToolButton>
    </div>
  )
}

function ToolButton({
  active,
  disabled,
  danger,
  onClick,
  title,
  children,
}: {
  active: boolean
  disabled?: boolean
  danger?: boolean
  onClick: () => void
  title: string
  children: React.ReactNode
}) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      title={title}
      className="w-10 h-10 rounded-lg flex items-center justify-center transition-all focus:outline-none disabled:opacity-30 disabled:cursor-not-allowed"
      style={{
        backgroundColor: active ? 'var(--primary-soft)' : 'transparent',
        border: active ? '1px solid var(--primary-border)' : '1px solid transparent',
        color: danger ? '#dc2626' : active ? 'var(--primary-ink)' : 'var(--text)',
      }}
      onMouseEnter={(e) => {
        if (!active && !disabled) e.currentTarget.style.backgroundColor = 'var(--surface)'
      }}
      onMouseLeave={(e) => {
        if (!active) e.currentTarget.style.backgroundColor = 'transparent'
      }}
    >
      {children}
    </button>
  )
}
