'use client'

import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { EditorTool } from './EditorToolbar'

export type AddElementKind = 'hotspot' | 'arrow' | 'tooltip' | 'media' | 'text'

// Horizontal toolbar across the top of the demo editors (Standard + Video Mix).
// Left cluster: back, editable title, type badge, settings gear, saved dot,
// undo/redo. Right cluster: Add element, pro tools, Preview / Share / Save.
export default function EditorTopBar({
  title,
  onTitleChange,
  badgeLabel,
  tool,
  onBack,
  onOpenSettings,
  onAddElement,
  zoomEnabled,
  zoomAvailable,
  onToggleZoom,
  guides,
  onToggleGuides,
  onUndo,
  canUndo,
  onRedo,
  canRedo,
  toolbarOpen,
  onToggleToolbar,
  onPreview,
  onShare,
  saving,
  dirty,
  onSave,
}: {
  title: string
  onTitleChange: (title: string) => void
  /** Demo-type badge, e.g. t('studio.ndStandard') / t('studio.ndVideo'). */
  badgeLabel: string
  tool: EditorTool
  onBack: () => void
  onOpenSettings: () => void
  onAddElement: (kind: AddElementKind) => void
  zoomEnabled: boolean
  zoomAvailable: boolean
  onToggleZoom: () => void
  guides: boolean
  onToggleGuides: () => void
  onUndo: () => void
  canUndo: boolean
  onRedo: () => void
  canRedo: boolean
  toolbarOpen: boolean
  onToggleToolbar: () => void
  onPreview: () => void
  onShare: () => void
  saving: boolean
  dirty: boolean
  onSave: () => void
}) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)

  return (
    <div
      className="flex items-center gap-2 px-4 py-2.5 relative"
      style={{ background: 'var(--panel)', borderBottom: '1px solid var(--border)', zIndex: 40 }}
    >
      <button onClick={onBack} title={t('studio.navDemos')} className="flex items-center gap-1.5 text-sm shrink-0" style={{ color: 'var(--text-muted)' }}>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="m15 18-6-6 6-6" /></svg>
        <span className="hidden 2xl:inline">{t('studio.navDemos')}</span>
      </button>
      <Divider />
      <input
        value={title}
        onChange={(e) => onTitleChange(e.target.value)}
        aria-label={t('studio.demoTitle')}
        className="font-bold text-sm bg-transparent outline-none w-36 min-[1760px]:w-52"
        style={{ padding: '7px 8px', borderRadius: 8, color: 'var(--text)' }}
      />
      <span className="inline-flex items-center shrink-0" style={{ fontSize: 11, fontWeight: 800, letterSpacing: '0.03em', textTransform: 'uppercase', padding: '3px 9px', borderRadius: 7, color: 'var(--primary-ink)', background: 'var(--primary-soft)' }}>
        {badgeLabel}
      </span>
      <button
        onClick={onOpenSettings}
        title={t('studio.demoSettings')}
        aria-label={t('studio.demoSettings')}
        className="w-8 h-8 grid place-items-center rounded-lg transition-colors shrink-0"
        style={{ color: 'var(--text-muted)' }}
        onMouseEnter={(e) => { e.currentTarget.style.background = 'var(--surface)'; e.currentTarget.style.color = 'var(--text)' }}
        onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; e.currentTarget.style.color = 'var(--text-muted)' }}
      >
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="12" r="3" />
          <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.09a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51h.09a1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.09a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
        </svg>
      </button>
      <span
        className="flex items-center gap-1.5 text-[12px] shrink-0 whitespace-nowrap"
        style={{ color: 'var(--green)' }}
        title={saving ? t('studio.saving') : dirty ? t('studio.draft') : t('studio.saved')}
      >
        <span className="w-1.5 h-1.5 rounded-full" style={{ background: dirty ? 'var(--text-dim)' : 'var(--green)' }} />
        <span className="hidden 2xl:inline">{saving ? t('studio.saving') : dirty ? t('studio.draft') : t('studio.saved')}</span>
      </span>

      <Divider />
      <HistoryButton onClick={onUndo} enabled={canUndo} label={t('studio.undo')} title={`${t('studio.undo')} (⌘Z)`}>
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M9 14 4 9l5-5" /><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11" /></svg>
      </HistoryButton>
      <HistoryButton onClick={onRedo} enabled={canRedo} label={t('studio.redo')} title={`${t('studio.redo')} (⌘⇧Z)`}>
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m15 14 5-5-5-5" /><path d="M20 9H9.5a5.5 5.5 0 0 0 0 11H13" /></svg>
      </HistoryButton>

      <div className="flex-1" />

      {/* Add element dropdown */}
      <div className="relative">
        <button
          onClick={() => setOpen((o) => !o)}
          className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-[13px] font-semibold whitespace-nowrap shrink-0"
          style={{ background: 'var(--primary-soft)', border: '1px solid var(--primary-border)', color: 'var(--primary-ink)' }}
        >
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12h14M12 5v14" /></svg>
          {t('studio.addElement')}
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="m6 9 6 6 6-6" /></svg>
        </button>
        {open && (
          <>
            <div className="fixed inset-0" style={{ zIndex: 50 }} onClick={() => setOpen(false)} />
            <div
              className="absolute right-0 mt-2 w-72 p-1.5 rounded-xl"
              style={{ background: 'var(--panel)', border: '1px solid var(--panel-border)', boxShadow: 'var(--sh-lg)', zIndex: 60 }}
            >
              <MenuItem icon={<TargetIcon />} title={t('studio.elemHotspot')} sub={t('studio.elemHotspotDesc')} checked={tool === 'hotspot'} onClick={() => { onAddElement('hotspot'); setOpen(false) }} />
              <MenuItem icon={<ArrowElIcon />} title={t('studio.elemArrow')} sub={t('studio.elemArrowDesc')} checked={tool === 'arrow'} onClick={() => { onAddElement('arrow'); setOpen(false) }} />
              <MenuItem icon={<TooltipIcon />} title={t('studio.elemTooltip')} sub={t('studio.elemTooltipDesc')} checked={tool === 'tooltip'} onClick={() => { onAddElement('tooltip'); setOpen(false) }} />
              <MenuItem icon={<MediaIcon />} title={t('studio.elemMediaModal')} sub={t('studio.elemMediaModalDesc')} onClick={() => { onAddElement('media'); setOpen(false) }} />
              <MenuItem icon={<TextIcon />} title={t('studio.elemTextModal')} sub={t('studio.elemTextModalDesc')} onClick={() => { onAddElement('text'); setOpen(false) }} />
              <MenuItem icon={<FormIcon />} title={t('studio.elemLeadForm')} sub={t('studio.elemLeadFormDesc')} soon />
            </div>
          </>
        )}
      </div>

      <Divider />

      {/* Pro tools — labels collapse to icon + tooltip on narrower screens. */}
      <ProTool
        active={toolbarOpen}
        onClick={onToggleToolbar}
        title={t('studio.toolbarToggle')}
        label={t('studio.toolbarToggle')}
        labelClassName="hidden 2xl:inline"
        icon={<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="3" width="7" height="7" rx="1" /><rect x="14" y="3" width="7" height="7" rx="1" /><rect x="3" y="14" width="7" height="7" rx="1" /><rect x="14" y="14" width="7" height="7" rx="1" /></svg>}
      />
      <ProTool
        active={zoomEnabled}
        disabled={!zoomAvailable}
        onClick={onToggleZoom}
        title={zoomEnabled ? t('studio.zoomEnabled') : t('studio.zoomDisabled')}
        label={t('studio.zoom')}
        labelClassName="hidden 2xl:inline"
        icon={<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="11" cy="11" r="7" /><line x1="21" y1="21" x2="16.5" y2="16.5" /><line x1="11" y1="8" x2="11" y2="14" /><line x1="8" y1="11" x2="14" y2="11" /></svg>}
      />
      <ProTool
        active={guides}
        onClick={onToggleGuides}
        title={guides ? t('studio.guidesOn') : t('studio.guides')}
        label={t('studio.guides')}
        labelClassName="hidden 2xl:inline"
        icon={<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M9 3v18M15 3v18M3 9h18M3 15h18" /></svg>}
      />
      <ProTool
        disabled badge="soon" label={t('studio.aiVoice')} title={t('studio.aiVoice')}
        labelClassName="hidden min-[1800px]:inline"
        icon={<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 2a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3z" /><path d="M19 10a7 7 0 0 1-14 0M12 17v4" /></svg>}
      />
      <ProTool
        disabled badge="soon" label={t('studio.videoAvatar')} title={t('studio.videoAvatar')}
        labelClassName="hidden min-[1800px]:inline"
        icon={<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></svg>}
      />

      <Divider />

      <button
        onClick={onPreview}
        className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-[13px] font-semibold whitespace-nowrap shrink-0"
        style={{ background: 'var(--panel)', border: '1px solid var(--border)', color: 'var(--text)' }}
      >
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7z" /><circle cx="12" cy="12" r="3" /></svg>
        {t('studio.preview')}
      </button>
      <button
        onClick={onShare}
        className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-[13px] font-semibold whitespace-nowrap shrink-0"
        style={{ background: 'var(--panel)', border: '1px solid var(--border)', color: 'var(--text)' }}
      >
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="18" cy="5" r="3" /><circle cx="6" cy="12" r="3" /><circle cx="18" cy="19" r="3" /><path d="m8.6 13.5 6.8 4M15.4 6.5l-6.8 4" /></svg>
        {t('share.share')}
      </button>
      <button
        onClick={onSave}
        disabled={saving || !dirty}
        className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-[13px] font-semibold text-white disabled:opacity-60 whitespace-nowrap shrink-0"
        style={{ background: 'var(--primary)', boxShadow: 'var(--sh-primary)' }}
      >
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z" /><path d="M17 21v-8H7v8M7 3v5h8" /></svg>
        {saving ? t('studio.saving') : dirty ? t('studio.save') : t('studio.saved')}
      </button>
    </div>
  )
}

function Divider() {
  return <span className="w-px h-6" style={{ background: 'var(--border)' }} />
}

// Undo / Redo pair — icon-only, styled like the Content Hub editor's `.icsm`
// buttons (always-bordered 32px squares, greyed via opacity when disabled).
// Inline tokens because `.icsm` is scoped to `.hub-app` and this bar isn't.
function HistoryButton({
  onClick, enabled, label, title, children,
}: {
  onClick: () => void
  enabled: boolean
  label: string
  title: string
  children: React.ReactNode
}) {
  return (
    <button
      onClick={onClick}
      disabled={!enabled}
      title={title}
      aria-label={label}
      className="grid place-items-center w-8 h-8 transition-colors disabled:opacity-40 disabled:cursor-default shrink-0"
      style={{
        color: 'var(--text-muted)',
        border: '1px solid var(--border)',
        borderRadius: 'var(--r-sm)',
        background: 'var(--panel)',
      }}
      onMouseEnter={(e) => { if (enabled) e.currentTarget.style.background = 'var(--surface)' }}
      onMouseLeave={(e) => { e.currentTarget.style.background = 'var(--panel)' }}
    >
      {children}
    </button>
  )
}

function ProTool({
  icon, label, onClick, active, disabled, badge, title, labelClassName,
}: {
  icon: React.ReactNode
  label: string
  onClick?: () => void
  active?: boolean
  disabled?: boolean
  badge?: 'pro' | 'soon'
  title?: string
  /** e.g. "hidden 2xl:inline" to collapse the label to icon + tooltip. */
  labelClassName?: string
}) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      title={title}
      aria-label={label}
      className="flex items-center gap-1.5 px-2 py-2 rounded-lg text-[12.5px] font-semibold transition-colors disabled:opacity-50 shrink-0"
      style={{
        color: 'var(--text)',
        background: active ? 'var(--primary-soft)' : 'transparent',
        border: `1px solid ${active ? 'var(--primary-border)' : 'transparent'}`,
      }}
      onMouseEnter={(e) => { if (!active && !disabled) e.currentTarget.style.background = 'var(--surface)' }}
      onMouseLeave={(e) => { if (!active) e.currentTarget.style.background = 'transparent' }}
    >
      <span style={{ color: 'var(--primary-ink)', display: 'inline-flex' }}>{icon}</span>
      <span className={labelClassName}>{label}</span>
      {badge === 'pro' && <Badge tone="pro" />}
      {badge === 'soon' && <Badge tone="soon" />}
    </button>
  )
}

function Badge({ tone }: { tone: 'pro' | 'soon' }) {
  const { t } = useTranslation()
  const pro = tone === 'pro'
  return (
    <span
      className="text-[9px] font-bold uppercase tracking-wide px-1.5 py-0.5 rounded-full"
      style={
        pro
          ? { background: 'var(--teal-soft)', color: 'var(--teal)' }
          : { background: 'var(--surface)', color: 'var(--text-dim)', border: '1px solid var(--border)' }
      }
    >
      {pro ? t('studio.proTag') : t('studio.soon')}
    </span>
  )
}

function MenuItem({
  icon, title, sub, onClick, soon, checked,
}: {
  icon: React.ReactNode
  title: string
  sub: string
  onClick?: () => void
  soon?: boolean
  checked?: boolean
}) {
  return (
    <button
      onClick={soon ? undefined : onClick}
      disabled={soon}
      className="w-full flex items-center gap-3 px-2.5 py-2.5 rounded-lg text-left transition-colors disabled:opacity-55"
      style={{ background: checked ? 'var(--primary-soft)' : 'transparent' }}
      onMouseEnter={(e) => { if (!soon && !checked) e.currentTarget.style.background = 'var(--surface)' }}
      onMouseLeave={(e) => { if (!checked) e.currentTarget.style.background = 'transparent' }}
    >
      <span className="shrink-0 w-8 h-8 rounded-lg grid place-items-center" style={{ background: checked ? 'var(--panel)' : 'var(--surface)', color: 'var(--primary-ink)' }}>{icon}</span>
      <span className="flex-1 min-w-0">
        <span className="block text-[13px] font-semibold truncate" style={{ color: 'var(--text)' }}>{title}</span>
        <span className="block text-[11px] truncate" style={{ color: 'var(--text-muted)' }}>{sub}</span>
      </span>
      {checked && (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--primary-ink)" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M20 6 9 17l-5-5" /></svg>
      )}
      {soon && <Badge tone="soon" />}
    </button>
  )
}

/* icons */
const TargetIcon = () => <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="3" /><circle cx="12" cy="12" r="8" /></svg>
const TooltipIcon = () => <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M7.9 20A9 9 0 1 0 4 16.1L2 22z" /></svg>
const ArrowElIcon = () => <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M5 19 17 7" /><path d="M9 7h8v8" /></svg>
const MediaIcon = () => <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="4" width="18" height="14" rx="2" /><path d="m9 9 4 3-4 3z" /></svg>
const TextIcon = () => <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M4 7V4h16v3M9 20h6M12 4v16" /></svg>
const FormIcon = () => <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 5h18M3 12h18M3 19h10" /></svg>
