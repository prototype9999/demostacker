'use client'

import { Suspense, useEffect, useState, useCallback } from 'react'
import { useSearchParams, useRouter } from 'next/navigation'
import { useTranslation } from 'react-i18next'
import { supabase } from '@/lib/supabase'
import { getDemo, replaceSteps, updateDemo } from '@/lib/studio/demo-service'
import type { Demo, DemoStep } from '@/lib/studio/types'
import StepList from '@/components/studio/editor/StepList'
import StepCanvas from '@/components/studio/editor/StepCanvas'
import HotspotEditor from '@/components/studio/editor/HotspotEditor'
import DemoMetaPanel from '@/components/studio/editor/DemoMetaPanel'
import DemoPlayer from '@/components/studio/player/DemoPlayer'

function Editor() {
  const { t } = useTranslation()
  const router = useRouter()
  const params = useSearchParams()
  const id = params.get('id')

  const [demo, setDemo] = useState<Demo | null>(null)
  const [steps, setSteps] = useState<DemoStep[]>([])
  const [activeIndex, setActiveIndex] = useState(0)
  const [selectedHotspot, setSelectedHotspot] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [dirty, setDirty] = useState(false)
  const [preview, setPreview] = useState(false)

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

  const patchMeta = useCallback((patch: Partial<Demo>) => {
    setDemo((prev) => (prev ? { ...prev, ...patch } : prev))
    setDirty(true)
  }, [])

  const save = useCallback(async () => {
    if (!supabase || !demo) return
    setSaving(true)
    try {
      await updateDemo(supabase, demo.id, {
        title: demo.title,
        description: demo.description ?? null,
        status: demo.status,
      })
      await replaceSteps(supabase, demo.id, steps)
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
        <button onClick={() => router.push('/studio/demos')} style={{ color: '#6366F1' }}>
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
          <DemoPlayer steps={steps} title={demo.title} />
        </div>
      </div>
    )
  }

  return (
    <div className="flex h-full" style={{ color: 'var(--text)' }}>
      {/* Steps rail */}
      <div className="w-44 shrink-0 h-full">
        <StepList
          steps={steps}
          activeIndex={activeIndex}
          onSelect={(i) => { setActiveIndex(i); setSelectedHotspot(null) }}
          onReorder={reorder}
          onDelete={deleteStep}
        />
      </div>

      {/* Canvas */}
      <div className="flex-1 min-w-0 h-full">
        {activeStep ? (
          <StepCanvas
            step={activeStep}
            selectedHotspotId={selectedHotspot}
            onSelectHotspot={setSelectedHotspot}
            onChange={updateStep}
          />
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
            style={{ background: 'var(--bg)', color: '#6366F1', border: '1px solid var(--border)' }}
          >
            ▶ {t('studio.preview')}
          </button>
        </div>

        {/* Per-step text */}
        {activeStep && (
          <div className="flex flex-col gap-2">
            <span className="text-xs font-bold uppercase tracking-wide" style={{ color: 'var(--text-muted)' }}>
              {t('studio.stepN', { n: activeIndex + 1 })}
            </span>
            <input
              value={activeStep.title ?? ''}
              onChange={(e) => updateStep({ ...activeStep, title: e.target.value })}
              placeholder={t('studio.stepTitle')}
              className="w-full px-2 py-1.5 rounded-md text-sm"
              style={{ background: 'var(--bg)', color: 'var(--text)', border: '1px solid var(--border)' }}
            />
            <textarea
              value={activeStep.caption ?? ''}
              onChange={(e) => updateStep({ ...activeStep, caption: e.target.value })}
              placeholder={t('studio.stepCaption')}
              rows={2}
              className="w-full px-2 py-1.5 rounded-md text-sm resize-none"
              style={{ background: 'var(--bg)', color: 'var(--text)', border: '1px solid var(--border)' }}
            />
          </div>
        )}

        {/* Selected hotspot */}
        {activeStep && selectedHotspot && (
          <HotspotEditor
            step={activeStep}
            hotspotId={selectedHotspot}
            onChange={updateStep}
            onSelect={setSelectedHotspot}
          />
        )}
        {activeStep && !selectedHotspot && (
          <p className="text-xs" style={{ color: 'var(--text-muted)' }}>{t('studio.drawHint')}</p>
        )}

        <div className="mt-auto pt-4" style={{ borderTop: '1px solid var(--border)' }}>
          <DemoMetaPanel demo={demo} saving={saving} dirty={dirty} onChange={patchMeta} onSave={save} />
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
