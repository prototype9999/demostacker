'use client'

import { useTranslation } from 'react-i18next'
import type { MediaKind } from '@/lib/studio/types'

export type EditorTool = 'select' | 'hotspot' | 'arrow' | 'tooltip' | 'text' | 'media'

// Vertical tool palette on the canvas's left edge. Stateless — driven by props.
// Select / Hotspot / Arrow / Tooltip are sticky modes; Text / Media insert immediately.
export default function EditorToolbar({
  tool,
  onTool,
  zoomEnabled,
  onToggleZoom,
  canDelete,
  onDelete,
  onCaptureClip,
  captureClipDisabled,
  mediaKind,
  onToggleKind,
}: {
  tool: EditorTool
  onTool: (t: EditorTool) => void
  zoomEnabled: boolean
  onToggleZoom: () => void
  canDelete: boolean
  onDelete: () => void
  /** Video Mix only: quick-cut a new clip step from the active source playhead. */
  onCaptureClip?: () => void
  captureClipDisabled?: boolean
  /** Video Mix only: the active step's kind, for the quick still↔video toggle. */
  mediaKind?: MediaKind
  /** Video Mix only: flip the active step between a video clip and a still frame. */
  onToggleKind?: () => void
}) {
  const { t } = useTranslation()

  return (
    <div
      className="flex flex-col items-center gap-1 p-1.5 rounded-xl self-start"
      style={{ background: 'var(--panel)', border: '1px solid var(--panel-border)', boxShadow: 'var(--sh-md)' }}
    >
      {onCaptureClip && (
        <>
          <ToolButton active={false} disabled={captureClipDisabled} onClick={onCaptureClip} title={t('studio.toolCaptureClip')}>
            {/* scissors — cut a clip */}
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="6" cy="6" r="3" /><circle cx="6" cy="18" r="3" />
              <line x1="20" y1="4" x2="8.12" y2="15.88" /><line x1="14.47" y1="14.48" x2="20" y2="20" /><line x1="8.12" y1="8.12" x2="12" y2="12" />
            </svg>
          </ToolButton>
          {onToggleKind && (
            <ToolButton
              active={false}
              onClick={onToggleKind}
              title={mediaKind === 'still' ? t('studio.vmSwitchToVideo') : t('studio.vmSwitchToStill')}
            >
              {mediaKind === 'still' ? (
                /* film — switch to video */
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M7 4v16M17 4v16M3 9h4M3 15h4M17 9h4M17 15h4" /></svg>
              ) : (
                /* image — switch to still */
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="3" width="18" height="18" rx="2" /><circle cx="9" cy="9" r="2" /><path d="m21 15-4.35-4.35a2 2 0 0 0-2.83 0L4 20" /></svg>
              )}
            </ToolButton>
          )}
          <div className="w-7 h-px my-0.5" style={{ background: 'var(--border)' }} />
        </>
      )}

      <ToolButton active={tool === 'select'} onClick={() => onTool('select')} title={t('studio.toolSelect')}>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M4 2l7 18 2.5-7.5L21 10z" /></svg>
      </ToolButton>

      <ToolButton active={tool === 'hotspot'} onClick={() => onTool('hotspot')} title={t('studio.elemHotspot')}>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <circle cx="12" cy="12" r="8" />
          <circle cx="12" cy="12" r="3" fill="currentColor" stroke="none" />
        </svg>
      </ToolButton>

      <ToolButton active={tool === 'arrow'} onClick={() => onTool('arrow')} title={t('studio.elemArrow')}>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M5 19 17 7" /><path d="M9 7h8v8" /></svg>
      </ToolButton>

      <ToolButton active={tool === 'tooltip'} onClick={() => onTool('tooltip')} title={t('studio.elemTooltip')}>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M7.9 20A9 9 0 1 0 4 16.1L2 22z" /></svg>
      </ToolButton>

      <ToolButton active={tool === 'text'} onClick={() => onTool('text')} title={t('studio.elemTextModal')}>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M4 7V4h16v3M9 20h6M12 4v16" /></svg>
      </ToolButton>

      <ToolButton active={tool === 'media'} onClick={() => onTool('media')} title={t('studio.elemMediaModal')}>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="4" width="18" height="14" rx="2" /><path d="m9 9 4 3-4 3z" /></svg>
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
