'use client'

import { Suspense, useEffect, useState, useCallback } from 'react'
import { useSearchParams, useRouter } from 'next/navigation'
import { useTranslation } from 'react-i18next'
import { supabase } from '@/lib/supabase'
import { getDemo, listDemos, replaceSteps, updateDemo } from '@/lib/studio/demo-service'
import { reflowSteps } from '@/lib/studio/sections'
import { useOrg } from '@/lib/org-context'
import { useStudioAuth } from '@/components/studio/StudioAuthGate'
import type { Demo, DemoStep, DemoListItem, SectionMeta, IntroCard, ExitCard } from '@/lib/studio/types'
import SectionedStepList from '@/components/studio/editor/SectionedStepList'
import StepCanvas from '@/components/studio/editor/StepCanvas'
import EditorToolbar, { type EditorTool } from '@/components/studio/editor/EditorToolbar'
import StepAccordion from '@/components/studio/editor/StepAccordion'
import DemoMetaPanel from '@/components/studio/editor/DemoMetaPanel'
import DemoPublishBar from '@/components/studio/editor/DemoPublishBar'
import TourPreview from '@/components/studio/editor/TourPreview'
import DemoPlayer from '@/components/studio/player/DemoPlayer'
import { IntroOverlay, ExitOverlay } from '@/components/studio/player/ElementOverlay'

function Editor() {
  const { t } = useTranslation()
  const router = useRouter()
  const params = useSearchParams()
  const { user } = useStudioAuth()
  const { canCreate, loading: orgLoading } = useOrg()
  const id = params.get('id')

  // Editing demos is a creator/admin capability; redirect viewers away.
  useEffect(() => {
    if (!orgLoading && !canCreate) router.replace('/studio/content')
  }, [orgLoading, canCreate, router])

  const [demo, setDemo] = useState<Demo | null>(null)
  const [otherDemos, setOtherDemos] = useState<DemoListItem[]>([])
  const [steps, setSteps] = useState<DemoStep[]>([])
  const [activeIndex, setActiveIndex] = useState(0)
  const [selectedElementId, setSelectedElementId] = useState<string | null>(null)
  const [tool, setTool] = useState<EditorTool>('select')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [dirty, setDirty] = useState(false)
  const [preview, setPreview] = useState(false)
  const [demoOpen, setDemoOpen] = useState(true)

  useEffect(() => {
    if (!supabase || !id) {
      setLoading(false)
      return
    }
    getDemo(supabase, id)
      .then((d) => {
        if (d) {
          const { steps, ...meta } = d
          setDemo(meta)
          setSteps(steps)
        }
      })
      .finally(() => setLoading(false))
  }, [id])

  // Other demos, for the exit-card "link a demo" picker.
  useEffect(() => {
    if (!supabase || !user) return
    listDemos(supabase, user).then(setOtherDemos).catch(() => setOtherDemos([]))
  }, [user])

  const activeStep = steps[activeIndex]

  const updateStep = useCallback(
    (next: DemoStep) => {
      setSteps((prev) => prev.map((s, i) => (i === activeIndex ? next : s)))
      setDirty(true)
    },
    [activeIndex],
  )

  const reorder = useCallback((index: number, delta: number) => {
    const j = index + delta
    setSteps((prev) => {
      if (j < 0 || j >= prev.length) return prev
      const next = [...prev]
      ;[next[index], next[j]] = [next[j], next[index]]
      return next
    })
    setActiveIndex((cur) => (cur === index ? index + delta : cur))
    setDirty(true)
  }, [])

  const deleteStep = useCallback((index: number) => {
    setSteps((prev) => prev.filter((_, i) => i !== index))
    setActiveIndex((cur) => Math.max(0, cur >= index ? cur - 1 : cur))
    setDirty(true)
  }, [])

  // Reassign a step to a section, then reflow so array order matches grouping.
  const assignStep = useCallback(
    (index: number, sectionId: string | undefined) => {
      if (!demo) return
      const activeId = steps[activeIndex]?.id
      const updated = steps.map((s, i) => (i === index ? { ...s, section_id: sectionId } : s))
      const reflowed = reflowSteps(updated, demo.sections)
      setSteps(reflowed)
      const newActive = reflowed.findIndex((s) => s.id === activeId)
      if (newActive >= 0) setActiveIndex(newActive)
      setDirty(true)
    },
    [demo, steps, activeIndex],
  )

  const patchMeta = useCallback((patch: Partial<Demo>) => {
    setDemo((prev) => (prev ? { ...prev, ...patch } : prev))
    setDirty(true)
  }, [])

  // Inline edits from the on-canvas welcome/exit card previews. Merge into the
  // existing card so we never drop the enabled flag or sibling fields.
  const updateIntro = useCallback((patch: Partial<IntroCard>) => {
    setDemo((prev) => (prev ? { ...prev, intro: { enabled: prev.intro?.enabled ?? false, ...prev.intro, ...patch } } : prev))
    setDirty(true)
  }, [])

  const updateOutro = useCallback((patch: Partial<ExitCard>) => {
    setDemo((prev) => (prev ? { ...prev, outro: { enabled: prev.outro?.enabled ?? false, ...prev.outro, ...patch } } : prev))
    setDirty(true)
  }, [])

  const addSection = useCallback(() => {
    setDemo((prev) => {
      if (!prev) return prev
      const section: SectionMeta = { id: crypto.randomUUID(), name: `Section ${prev.sections.length + 1}` }
      return { ...prev, sections: [...prev.sections, section] }
    })
    setDirty(true)
  }, [])

  const renameSection = useCallback((sectionId: string, name: string) => {
    setDemo((prev) =>
      prev ? { ...prev, sections: prev.sections.map((s) => (s.id === sectionId ? { ...s, name } : s)) } : prev,
    )
    setDirty(true)
  }, [])

  // Delete a section; its steps fall back to "Ungrouped".
  const deleteSection = useCallback((sectionId: string) => {
    if (!demo) return
    const sections = demo.sections.filter((s) => s.id !== sectionId)
    const activeId = steps[activeIndex]?.id
    const cleared = steps.map((s) => (s.section_id === sectionId ? { ...s, section_id: undefined } : s))
    const reflowed = reflowSteps(cleared, sections)
    setDemo({ ...demo, sections })
    setSteps(reflowed)
    const newActive = reflowed.findIndex((s) => s.id === activeId)
    if (newActive >= 0) setActiveIndex(newActive)
    setDirty(true)
  }, [demo, steps, activeIndex])

  const toggleZoom = useCallback(() => {
    if (!activeStep) return
    const enabled = !(activeStep.zoom?.enabled ?? false)
    updateStep({ ...activeStep, zoom: { ...(activeStep.zoom ?? {}), enabled } })
  }, [activeStep, updateStep])

  const deleteSelected = useCallback(() => {
    if (!activeStep || !selectedElementId) return
    updateStep({ ...activeStep, hotspots: activeStep.hotspots.filter((h) => h.id !== selectedElementId) })
    setSelectedElementId(null)
  }, [activeStep, selectedElementId, updateStep])

  const save = useCallback(async () => {
    if (!supabase || !demo) return
    setSaving(true)
    try {
      const ordered = reflowSteps(steps, demo.sections)
      await updateDemo(supabase, demo.id, {
        title: demo.title,
        description: demo.description ?? null,
        status: demo.status,
        sections: demo.sections,
        intro: demo.intro ?? null,
        outro: demo.outro ?? null,
        tour: demo.tour ?? null,
      })
      await replaceSteps(supabase, demo.id, ordered)
      setSteps(ordered)
      setDirty(false)
    } finally {
      setSaving(false)
    }
  }, [demo, steps])

  if (loading) {
    return <div className="p-8 text-sm" style={{ color: 'var(--text-muted)' }}>{t('common.loading')}</div>
  }
  if (!demo) {
    return (
      <div className="p-8 text-sm" style={{ color: 'var(--text-muted)' }}>
        {t('studio.demoNotFound')}{' '}
        <button onClick={() => router.push('/studio/demos')} style={{ color: '#FA7A05' }}>
          {t('studio.backToDemos')}
        </button>
      </div>
    )
  }

  if (preview) {
    return (
      <div className="flex flex-col h-full">
        <div className="flex items-center justify-between px-4 py-2" style={{ borderBottom: '1px solid var(--border)' }}>
          <span className="font-semibold" style={{ color: 'var(--text)' }}>{demo.title}</span>
          <button
            onClick={() => setPreview(false)}
            className="px-3 py-1.5 rounded-md text-sm font-medium"
            style={{ background: 'var(--surface)', color: 'var(--text)', border: '1px solid var(--border)' }}
          >
            {t('studio.exitPreview')}
          </button>
        </div>
        <div className="flex-1 min-h-0">
          <DemoPlayer steps={steps} title={demo.title} intro={demo.intro} outro={demo.outro} sections={demo.sections} tour={demo.tour} />
        </div>
      </div>
    )
  }

  return (
    <div className="flex h-full" style={{ color: 'var(--text)' }}>
      {/* Steps + sections rail */}
      <div className="w-48 shrink-0 h-full">
        <SectionedStepList
          steps={steps}
          sections={demo.sections}
          activeIndex={activeIndex}
          onSelect={(i) => { setActiveIndex(i); setSelectedElementId(null) }}
          onReorder={reorder}
          onDelete={deleteStep}
          onAddSection={addSection}
          onRenameSection={renameSection}
          onDeleteSection={deleteSection}
          onAssignStep={assignStep}
        />
      </div>

      {/* Canvas with floating left toolbar */}
      <div className="flex-1 min-w-0 h-full relative">
        {activeStep ? (
          <>
            <StepCanvas
              step={activeStep}
              tool={tool}
              selectedElementId={selectedElementId}
              onSelectElement={setSelectedElementId}
              onChange={updateStep}
              cardOverlay={
                <>
                  {activeIndex === 0 && demo.intro && demo.intro.enabled && (
                    <IntroOverlay intro={demo.intro} onStart={() => {}} editable onChange={updateIntro} />
                  )}
                  {activeIndex === steps.length - 1 && demo.outro && demo.outro.enabled && (
                    <ExitOverlay outro={demo.outro} onReplay={() => {}} editable onChange={updateOutro} />
                  )}
                  {demo.tour?.enabled && demo.sections.length > 0 && (
                    <TourPreview
                      steps={steps}
                      sections={demo.sections}
                      title={demo.title}
                      activeIndex={activeIndex}
                      onJump={(i) => { setActiveIndex(i); setSelectedElementId(null) }}
                    />
                  )}
                </>
              }
            />
            <div className="absolute left-3 top-1/2 -translate-y-1/2 z-30">
              <EditorToolbar
                tool={tool}
                onTool={setTool}
                zoomEnabled={activeStep.zoom?.enabled ?? false}
                onToggleZoom={toggleZoom}
                canDelete={!!selectedElementId}
                onDelete={deleteSelected}
              />
            </div>
          </>
        ) : (
          <div className="flex items-center justify-center h-full text-sm" style={{ color: 'var(--text-muted)' }}>
            {t('studio.noSteps')}
          </div>
        )}
      </div>

      {/* Inspector */}
      <div className="w-72 shrink-0 h-full overflow-auto p-4 flex flex-col gap-5" style={{ borderLeft: '1px solid var(--border)', background: 'var(--surface)' }}>
        <div className="flex items-center justify-between">
          <button onClick={() => router.push('/studio/demos')} className="text-xs" style={{ color: 'var(--text-muted)' }}>
            ‹ {t('studio.backToDemos')}
          </button>
          <button
            onClick={() => setPreview(true)}
            className="px-3 py-1 rounded-md text-xs font-semibold"
            style={{ background: 'var(--bg)', color: '#FA7A05', border: '1px solid var(--border)' }}
          >
            ▶ {t('studio.preview')}
          </button>
        </div>

        {/* Demo-level settings (general) — collapsible to save space */}
        <div className="flex flex-col gap-2">
          <button
            onClick={() => setDemoOpen((o) => !o)}
            className="flex items-center justify-between w-full"
          >
            <span className="text-xs font-bold uppercase tracking-wide" style={{ color: 'var(--text-muted)' }}>
              {t('studio.demoSettings')}
            </span>
            <span
              className="shrink-0 flex items-center justify-center w-6 h-6 rounded-md transition-transform"
              style={{ color: 'var(--text)', background: 'var(--bg)', border: '1px solid var(--border)', transform: demoOpen ? 'rotate(180deg)' : 'none' }}
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <path d="m6 9 6 6 6-6" />
              </svg>
            </span>
          </button>
          {demoOpen && <DemoMetaPanel demo={demo} otherDemos={otherDemos} onChange={patchMeta} />}
        </div>

        {/* Per-step settings (collapsible stack) */}
        <StepAccordion
          steps={steps}
          activeIndex={activeIndex}
          selectedElementId={selectedElementId}
          onSelectStep={(i) => { setActiveIndex(i); setSelectedElementId(null) }}
          onChangeStep={updateStep}
          onSelectElement={setSelectedElementId}
        />

        {/* Publish + save — always the last thing at the bottom */}
        <div className="mt-auto pt-4" style={{ borderTop: '1px solid var(--border)' }}>
          <DemoPublishBar demo={demo} saving={saving} dirty={dirty} onChange={patchMeta} onSave={save} />
        </div>
      </div>
    </div>
  )
}

export default function EditDemoPage() {
  return (
    <Suspense fallback={<div className="p-8 text-sm" style={{ color: 'var(--text-muted)' }}>Loading…</div>}>
      <Editor />
    </Suspense>
  )
}
