'use client'

import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { DemoStep, SectionMeta } from '@/lib/studio/types'
import { groupSteps } from '@/lib/studio/sections'

export type PageMode = 'intro' | 'outro' | null
export type AddStepKind = 'page' | 'library' | 'upload' | 'import'

// Left rail: Intro / Outro page cards (always present, selectable), step
// thumbnails grouped into editor-only sections, and a prominent Add-step menu.
export default function SectionedStepList({
  steps,
  sections,
  activeIndex,
  pageMode,
  introEnabled,
  outroEnabled,
  onSelect,
  onSelectPage,
  onToggleIntro,
  onToggleOutro,
  onReorder,
  onDelete,
  onAddSection,
  onRenameSection,
  onDeleteSection,
  onAssignStep,
  onAddStep,
}: {
  steps: DemoStep[]
  sections: SectionMeta[]
  activeIndex: number
  pageMode: PageMode
  introEnabled: boolean
  outroEnabled: boolean
  onSelect: (index: number) => void
  onSelectPage: (mode: 'intro' | 'outro') => void
  onToggleIntro: () => void
  onToggleOutro: () => void
  onReorder: (index: number, delta: number) => void
  onDelete: (index: number) => void
  onAddSection: () => void
  onRenameSection: (id: string, name: string) => void
  onDeleteSection: (id: string) => void
  onAssignStep: (index: number, sectionId: string | undefined) => void
  onAddStep: (kind: AddStepKind) => void
}) {
  const { t } = useTranslation()
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set())
  const [renaming, setRenaming] = useState<string | null>(null)
  const [addOpen, setAddOpen] = useState(false)

  const groups = groupSteps(steps, sections)
  const toggle = (id: string) =>
    setCollapsed((prev) => {
      const next = new Set(prev)
      next.has(id) ? next.delete(id) : next.add(id)
      return next
    })

  const stepActive = (i: number) => pageMode === null && i === activeIndex

  return (
    <div className="flex flex-col h-full" style={{ background: 'var(--panel)', borderRight: '1px solid var(--border)' }}>
      <div className="flex-1 overflow-y-auto p-3 flex flex-col gap-3.5">
        {/* Intro page card */}
        <PageCard
          title={t('studio.introPage')}
          sub={t('studio.introHero')}
          tone="intro"
          active={pageMode === 'intro'}
          enabled={introEnabled}
          onToggle={onToggleIntro}
          onClick={() => onSelectPage('intro')}
        />

        {/* Sections + ungrouped steps */}
        {groups.map((group) => {
          const key = group.section?.id ?? '__ungrouped__'
          const isCollapsed = group.section ? collapsed.has(group.section.id) : false
          return (
            <div key={key} className="flex flex-col gap-2">
              <div className="flex items-center gap-1 px-0.5" style={{ color: 'var(--text-muted)' }}>
                {group.section ? (
                  <>
                    <button onClick={() => toggle(group.section!.id)} className="text-[11px] w-4">{isCollapsed ? '▸' : '▾'}</button>
                    {renaming === group.section.id ? (
                      <input
                        autoFocus
                        defaultValue={group.section.name}
                        onBlur={(e) => { onRenameSection(group.section!.id, e.target.value || group.section!.name); setRenaming(null) }}
                        onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur() }}
                        className="flex-1 px-1 py-0.5 rounded text-[11px]"
                        style={{ background: 'var(--input-bg)', color: 'var(--text)', border: '1px solid var(--border)' }}
                      />
                    ) : (
                      <button
                        onClick={() => setRenaming(group.section!.id)}
                        className="flex-1 text-left text-[11px] font-bold uppercase tracking-wide truncate"
                        style={{ color: 'var(--text-muted)' }}
                        title={t('studio.renameSection')}
                      >
                        {group.section.name}
                      </button>
                    )}
                    <span className="text-[10px] font-semibold" style={{ color: 'var(--text-dim)' }}>{group.items.length}</span>
                    <button onClick={() => onDeleteSection(group.section!.id)} className="text-xs px-1" title={t('studio.deleteSection')}>✕</button>
                  </>
                ) : (
                  <div className="flex items-center justify-between w-full">
                    <span className="text-[11px] font-bold uppercase tracking-wide" style={{ color: 'var(--text-muted)' }}>{t('studio.ungrouped')}</span>
                    <span className="text-[10px] font-semibold" style={{ color: 'var(--text-dim)' }}>{group.items.length}</span>
                  </div>
                )}
              </div>

              {!isCollapsed && (
                <div className="flex flex-col gap-1.5">
                  {group.items.map(({ step, index }, posInGroup) => (
                    <StepThumb
                      key={step.id}
                      step={step}
                      index={index}
                      active={stepActive(index)}
                      sections={sections}
                      sectionId={group.section?.id}
                      canUp={posInGroup > 0}
                      canDown={posInGroup < group.items.length - 1}
                      onSelect={() => onSelect(index)}
                      onReorder={onReorder}
                      onDelete={() => onDelete(index)}
                      onAssign={(sid) => onAssignStep(index, sid)}
                    />
                  ))}
                </div>
              )}
            </div>
          )
        })}

        {/* + Section */}
        <button
          onClick={onAddSection}
          className="flex items-center justify-center gap-1.5 py-2 rounded-lg text-[12px] font-semibold transition-colors"
          style={{ color: 'var(--text-muted)', border: '1px dashed var(--border)' }}
          onMouseEnter={(e) => { e.currentTarget.style.color = 'var(--text)'; e.currentTarget.style.borderColor = 'var(--text-dim)' }}
          onMouseLeave={(e) => { e.currentTarget.style.color = 'var(--text-muted)'; e.currentTarget.style.borderColor = 'var(--border)' }}
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12h14M12 5v14" /></svg>
          {t('studio.section')}
        </button>

        {/* Outro page card */}
        <PageCard
          title={t('studio.outroPage')}
          sub={t('studio.outroCta')}
          tone="outro"
          active={pageMode === 'outro'}
          enabled={outroEnabled}
          onToggle={onToggleOutro}
          onClick={() => onSelectPage('outro')}
        />
      </div>

      {/* Add step */}
      <div className="p-3 relative" style={{ borderTop: '1px solid var(--border)' }}>
        {addOpen && (
          <>
            <div className="fixed inset-0" style={{ zIndex: 50 }} onClick={() => setAddOpen(false)} />
            <div
              className="absolute left-3 right-3 bottom-full mb-2 p-1.5 rounded-xl"
              style={{ background: 'var(--panel)', border: '1px solid var(--panel-border)', boxShadow: 'var(--sh-lg)', zIndex: 60 }}
            >
              <AddMenuItem icon={<PageIcon />} title={t('studio.addStepIntroOutro')} sub={t('studio.addStepIntroOutroDesc')} onClick={() => { onAddStep('page'); setAddOpen(false) }} />
              <AddMenuItem icon={<FormIcon />} title={t('studio.elemLeadForm')} sub={t('studio.elemLeadFormDesc')} soon />
              <AddMenuItem icon={<LibraryIcon />} title={t('studio.addStepLibrary')} sub={t('studio.addStepLibraryDesc')} onClick={() => { onAddStep('library'); setAddOpen(false) }} />
              <AddMenuItem icon={<UploadIcon />} title={t('studio.addStepUpload')} sub={t('studio.addStepUploadDesc')} onClick={() => { onAddStep('upload'); setAddOpen(false) }} />
              <AddMenuItem icon={<ImportIcon />} title={t('studio.addStepImport')} sub={t('studio.addStepImportDesc')} onClick={() => { onAddStep('import'); setAddOpen(false) }} />
              <div className="px-2.5 pt-2 pb-1 text-[10px] font-bold uppercase tracking-wide" style={{ color: 'var(--text-dim)' }}>{t('studio.record')}</div>
              <AddMenuItem icon={<ChromeIcon />} title={t('studio.chromeExtension')} sub={t('studio.chromeExtensionDesc')} soon />
              <AddMenuItem icon={<DesktopIcon />} title={t('studio.desktopApp')} sub={t('studio.desktopAppDesc')} soon />
            </div>
          </>
        )}
        <button
          onClick={() => setAddOpen((o) => !o)}
          className="w-full flex items-center justify-center gap-2 py-3 rounded-xl text-sm font-bold text-white"
          style={{ background: 'var(--primary)', boxShadow: 'var(--sh-primary)' }}
        >
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12h14M12 5v14" /></svg>
          {t('studio.addStep')}
        </button>
      </div>
    </div>
  )
}

function PageCard({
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

function StepThumb({
  step, index, active, sections, sectionId, canUp, canDown, onSelect, onReorder, onDelete, onAssign,
}: {
  step: DemoStep
  index: number
  active: boolean
  sections: SectionMeta[]
  sectionId: string | undefined
  canUp: boolean
  canDown: boolean
  onSelect: () => void
  onReorder: (index: number, delta: number) => void
  onDelete: () => void
  onAssign: (sectionId: string | undefined) => void
}) {
  const { t } = useTranslation()
  const count = step.hotspots.length
  return (
    <div
      onClick={onSelect}
      className="group/thumb relative rounded-xl cursor-pointer transition-colors p-1.5"
      style={{
        background: active ? 'var(--primary-soft)' : 'transparent',
        border: `${active ? 2 : 1}px solid ${active ? 'var(--primary-border)' : 'var(--border)'}`,
      }}
      onMouseEnter={(e) => { if (!active) e.currentTarget.style.background = 'var(--surface)' }}
      onMouseLeave={(e) => { if (!active) e.currentTarget.style.background = 'transparent' }}
    >
      {/* Large screenshot preview */}
      <div className="relative w-full rounded-lg overflow-hidden" style={{ aspectRatio: '16 / 10', border: '1px solid var(--border)', background: 'var(--panel-2)' }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={step.image_url} alt={`Step ${index + 1}`} className="w-full h-full object-cover" draggable={false} />

        {/* number badge */}
        <span className="absolute top-1.5 left-1.5 w-5 h-5 grid place-items-center rounded-md text-[11px] font-bold" style={{ background: 'rgba(255,255,255,0.92)', color: '#14213D', boxShadow: '0 1px 3px rgba(0,0,0,0.25)' }}>{index + 1}</span>

        {/* hover controls */}
        <span className="absolute right-1.5 top-1.5 flex items-center gap-0.5 opacity-0 group-hover/thumb:opacity-100 transition-opacity">
          <CtrlBtn disabled={!canUp} onClick={(e) => { e.stopPropagation(); onReorder(index, -1) }} title={t('studio.moveLeft')}>↑</CtrlBtn>
          <CtrlBtn disabled={!canDown} onClick={(e) => { e.stopPropagation(); onReorder(index, 1) }} title={t('studio.moveRight')}>↓</CtrlBtn>
          {sections.length > 0 && (
            <select
              value={sectionId ?? ''}
              onClick={(e) => e.stopPropagation()}
              onChange={(e) => onAssign(e.target.value || undefined)}
              className="text-[10px] rounded px-0.5 py-0.5 max-w-[64px]"
              style={{ background: 'var(--panel)', color: 'var(--text)', border: '1px solid var(--border)' }}
              title={t('studio.addStepHere')}
            >
              <option value="">{t('studio.ungrouped')}</option>
              {sections.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          )}
          <CtrlBtn onClick={(e) => { e.stopPropagation(); onDelete() }} title={t('studio.delete')} danger>✕</CtrlBtn>
        </span>
      </div>

      {/* title + element count */}
      <div className="px-1 pt-1.5 pb-0.5">
        <span className="block text-[12.5px] font-semibold truncate" style={{ color: active ? 'var(--primary-ink)' : 'var(--text)' }}>
          {step.title?.trim() || t('studio.stepN', { n: index + 1 })}
        </span>
        <span className="flex items-center gap-1 text-[10.5px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
          <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2"><circle cx="12" cy="12" r="3" /><circle cx="12" cy="12" r="8" /></svg>
          {count > 0 ? `${count} ${t('studio.element')}` : '—'}
        </span>
      </div>
    </div>
  )
}

function CtrlBtn({
  children, onClick, disabled, danger, title,
}: {
  children: React.ReactNode
  onClick: (e: React.MouseEvent) => void
  disabled?: boolean
  danger?: boolean
  title: string
}) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      title={title}
      className="w-5 h-5 rounded grid place-items-center text-[11px] disabled:opacity-30"
      style={{ background: 'var(--panel)', border: '1px solid var(--border)', color: danger ? '#dc2626' : 'var(--text)' }}
    >
      {children}
    </button>
  )
}

function AddMenuItem({
  icon, title, sub, onClick, soon,
}: {
  icon: React.ReactNode
  title: string
  sub: string
  onClick?: () => void
  soon?: boolean
}) {
  const { t } = useTranslation()
  return (
    <button
      onClick={soon ? undefined : onClick}
      disabled={soon}
      className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-left transition-colors disabled:opacity-55"
      onMouseEnter={(e) => { if (!soon) e.currentTarget.style.background = 'var(--surface)' }}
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

/* icons */
const PageIcon = () => <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" /></svg>
const FormIcon = () => <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 5h18M3 12h18M3 19h10" /></svg>
const LibraryIcon = () => <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 7h18v13H3z" /><path d="M8 7V4h8v3" /></svg>
const UploadIcon = () => <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 16V4M7 9l5-5 5 5M5 20h14" /></svg>
const ImportIcon = () => <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M4 4h16v12H4z" /><path d="M2 20h20M10 9l4 1-4 1z" /></svg>
const ChromeIcon = () => <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="3.5" /></svg>
const DesktopIcon = () => <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="2" y="4" width="20" height="13" rx="2" /><path d="M8 21h8M12 17v4" /></svg>
