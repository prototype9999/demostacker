'use client'

import { Fragment, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { DemoAsset, DemoStep, SectionMeta } from '@/lib/studio/types'
import { groupSteps } from '@/lib/studio/sections'
import AddStepMenu, { type AddStepMenuSection } from './AddStepMenu'
import InsertStepZone from './InsertStepZone'
import PageCard from './PageCard'
import SectionHeaderRow from './SectionHeaderRow'
import { RailStepControls } from './RailCtrlBtn'
import { autoplaySummary } from './StepAutoplayDialog'
import SourcesList from './SourcesList'

export type PageMode = 'intro' | 'outro' | null
export type AddStepKind = 'page' | 'library' | 'upload' | 'import'
/** Insertion point for a new step: flat index + the section it lands in. */
export interface AddStepAt {
  index: number
  sectionId?: string
}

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
  onDuplicate,
  onAutoplay,
  onDelete,
  onAddSection,
  onRenameSection,
  onDeleteSection,
  onAssignStep,
  onAddStep,
  assets,
  activeAssetId,
  sourceViewActive,
  onSelectAsset,
  onAddSource,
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
  onDuplicate: (index: number) => void
  onAutoplay: (index: number) => void
  onDelete: (index: number) => void
  onAddSection: () => void
  onRenameSection: (id: string, name: string) => void
  onDeleteSection: (id: string) => void
  onAssignStep: (index: number, sectionId: string | undefined) => void
  /** `at` omitted = append (bottom button); set = insert at that position. */
  onAddStep: (kind: AddStepKind, at?: AddStepAt) => void
  /** Optional SOURCES block (source-based Standard flow) — rendered when passed. */
  assets?: DemoAsset[]
  activeAssetId?: string | null
  sourceViewActive?: boolean
  onSelectAsset?: (id: string) => void
  onAddSource?: () => void
}) {
  const { t } = useTranslation()
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set())
  const [addOpen, setAddOpen] = useState(false)
  // Insert zone whose menu is open (anchored between two step cards).
  const [insertAnchor, setInsertAnchor] = useState<AddStepAt | null>(null)

  // Menu contents shared by the bottom Add-step button and the insert zones.
  const menuSections = (at?: AddStepAt): AddStepMenuSection[] => {
    const pick = (kind: AddStepKind) => () => { onAddStep(kind, at); setAddOpen(false); setInsertAnchor(null) }
    return [
      {
        items: [
          { icon: <PageIcon />, title: t('studio.addStepIntroOutro'), sub: t('studio.addStepIntroOutroDesc'), onClick: pick('page') },
          { icon: <FormIcon />, title: t('studio.elemLeadForm'), sub: t('studio.elemLeadFormDesc'), soon: true },
          { icon: <LibraryIcon />, title: t('studio.addStepLibrary'), sub: t('studio.addStepLibraryDesc'), onClick: pick('library') },
          { icon: <UploadIcon />, title: t('studio.addStepUpload'), sub: t('studio.addStepUploadDesc'), onClick: pick('upload') },
          { icon: <ImportIcon />, title: t('studio.addStepImport'), sub: t('studio.addStepImportDesc'), onClick: pick('import') },
        ],
      },
      {
        label: t('studio.record'),
        items: [
          { icon: <ChromeIcon />, title: t('studio.chromeExtension'), sub: t('studio.chromeExtensionDesc'), soon: true },
          { icon: <DesktopIcon />, title: t('studio.desktopApp'), sub: t('studio.desktopAppDesc'), soon: true },
        ],
      },
    ]
  }

  const groups = groupSteps(steps, sections)
  const toggle = (id: string) =>
    setCollapsed((prev) => {
      const next = new Set(prev)
      next.has(id) ? next.delete(id) : next.add(id)
      return next
    })

  const stepActive = (i: number) => pageMode === null && !sourceViewActive && i === activeIndex

  return (
    <div className="flex flex-col h-full" style={{ background: 'var(--panel)', borderRight: '1px solid var(--border)' }}>
      {/* Sources — same block as the Video Mix rail */}
      {assets && onSelectAsset && onAddSource && (
        <SourcesList
          assets={assets}
          activeAssetId={activeAssetId ?? null}
          active={!!sourceViewActive}
          onSelect={onSelectAsset}
          onAdd={onAddSource}
        />
      )}
      <div className="flex-1 overflow-y-auto p-3 flex flex-col gap-3.5">
        {/* + Section — top of the rail, matching the Video Mix editor. */}
        <button
          onClick={onAddSection}
          className="flex items-center justify-center gap-1.5 py-2 rounded-lg text-[12px] font-semibold transition-colors shrink-0"
          style={{ color: 'var(--text-muted)', border: '1px dashed var(--border)' }}
          onMouseEnter={(e) => { e.currentTarget.style.color = 'var(--text)'; e.currentTarget.style.borderColor = 'var(--text-dim)' }}
          onMouseLeave={(e) => { e.currentTarget.style.color = 'var(--text-muted)'; e.currentTarget.style.borderColor = 'var(--border)' }}
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12h14M12 5v14" /></svg>
          {t('studio.section')}
        </button>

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
              <SectionHeaderRow
                section={group.section}
                count={group.items.length}
                collapsed={isCollapsed}
                onToggleCollapse={() => group.section && toggle(group.section.id)}
                onRename={(name) => group.section && onRenameSection(group.section.id, name)}
                onDelete={() => group.section && onDeleteSection(group.section.id)}
              />

              {!isCollapsed && (
                <div className="flex flex-col gap-1.5">
                  {group.items.map(({ step, index }, posInGroup) => (
                    <Fragment key={step.id}>
                      <InsertStepZone onClick={() => setInsertAnchor({ index, sectionId: group.section?.id })}>
                        {insertAnchor?.index === index && (
                          <AddStepMenu onClose={() => setInsertAnchor(null)} sections={menuSections(insertAnchor)} />
                        )}
                      </InsertStepZone>
                      <StepThumb
                        step={step}
                        index={index}
                        active={stepActive(index)}
                        sections={sections}
                        sectionId={group.section?.id}
                        canUp={posInGroup > 0}
                        canDown={posInGroup < group.items.length - 1}
                        onSelect={() => onSelect(index)}
                        onReorder={onReorder}
                        onDuplicate={() => onDuplicate(index)}
                        onAutoplay={() => onAutoplay(index)}
                        onDelete={() => onDelete(index)}
                        onAssign={(sid) => onAssignStep(index, sid)}
                      />
                    </Fragment>
                  ))}
                </div>
              )}
            </div>
          )
        })}

        {/* Insert after the very last step (zones above cards cover the rest). */}
        {steps.length > 0 && (
          <InsertStepZone onClick={() => setInsertAnchor({ index: steps.length, sectionId: steps[steps.length - 1]?.section_id })}>
            {insertAnchor?.index === steps.length && (
              <AddStepMenu onClose={() => setInsertAnchor(null)} sections={menuSections(insertAnchor)} />
            )}
          </InsertStepZone>
        )}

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
        {addOpen && <AddStepMenu onClose={() => setAddOpen(false)} sections={menuSections()} />}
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

function StepThumb({
  step, index, active, sections, sectionId, canUp, canDown, onSelect, onReorder, onDuplicate, onAutoplay, onDelete, onAssign,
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
  onDuplicate: () => void
  onAutoplay: () => void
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

        {/* hover controls — shared with the Video Mix rail */}
        <RailStepControls
          hoverClass="group-hover/thumb:opacity-100"
          canUp={canUp}
          canDown={canDown}
          onMoveUp={() => onReorder(index, -1)}
          onMoveDown={() => onReorder(index, 1)}
          sections={sections}
          sectionId={sectionId}
          onAssign={onAssign}
          onDuplicate={onDuplicate}
          onAutoplay={onAutoplay}
          autoplaySub={autoplaySummary(step, t)}
          onDelete={onDelete}
        />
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

/* icons */
const PageIcon = () => <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" /></svg>
const FormIcon = () => <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 5h18M3 12h18M3 19h10" /></svg>
const LibraryIcon = () => <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 7h18v13H3z" /><path d="M8 7V4h8v3" /></svg>
const UploadIcon = () => <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 16V4M7 9l5-5 5 5M5 20h14" /></svg>
const ImportIcon = () => <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M4 4h16v12H4z" /><path d="M2 20h20M10 9l4 1-4 1z" /></svg>
const ChromeIcon = () => <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="3.5" /></svg>
const DesktopIcon = () => <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="2" y="4" width="20" height="13" rx="2" /><path d="M8 21h8M12 17v4" /></svg>
