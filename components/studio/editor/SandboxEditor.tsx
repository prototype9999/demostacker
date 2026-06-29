'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { useSearchParams, useRouter } from 'next/navigation'
import { useTranslation } from 'react-i18next'
import { supabase } from '@/lib/supabase'
import { getDemo, updateDemo } from '@/lib/studio/demo-service'
import {
  getSandboxScreens,
  getSandboxLinkmap,
  updateSandboxScreen,
  deleteSandboxScreen,
  saveSandboxLinkmap,
} from '@/lib/studio/sandbox-service'
import { useOrg } from '@/lib/org-context'
import { useStudioAuth } from '@/components/studio/StudioAuthGate'
import type { Demo } from '@/lib/studio/types'
import { asInteraction } from '@/lib/studio/sandbox-types'
import type { SandboxScreen, InteractionMap } from '@/lib/studio/sandbox-types'
import DemoPublishBar from '@/components/studio/editor/DemoPublishBar'
import SandboxFrame, { type SandboxClick } from '@/components/studio/sandbox/SandboxFrame'
import SandboxPlayer from '@/components/studio/sandbox/SandboxPlayer'
import { useSandboxPreload } from '@/components/studio/sandbox/useSandboxPreload'

type Mode = 'edit' | 'interactions'

// Editor surface for demo_type === 'sandbox': a screen rail, an iframe canvas with
// click-to-edit text + click-to-wire navigation, and an inspector listing the
// per-screen text edits and link targets. Mirrors the StandardEditor three-pane
// shell + save/dirty/publish flow, but over sandbox_screens / sandbox_linkmaps.
export default function SandboxEditor() {
  const { t } = useTranslation()
  const router = useRouter()
  const params = useSearchParams()
  const { user } = useStudioAuth()
  const { canCreate, loading: orgLoading } = useOrg()
  const id = params.get('id')

  useEffect(() => {
    if (!orgLoading && !canCreate) router.replace('/studio/content')
  }, [orgLoading, canCreate, router])

  const [demo, setDemo] = useState<Demo | null>(null)
  const [screens, setScreens] = useState<SandboxScreen[]>([])
  const [interactions, setInteractions] = useState<InteractionMap>({})
  const [activeIndex, setActiveIndex] = useState(0)
  const [mode, setMode] = useState<Mode>('edit')
  const [editing, setEditing] = useState<{ selector: string; value: string; rect: SandboxClick['rect'] } | null>(null)
  const [linking, setLinking] = useState<{ selector: string; rect: SandboxClick['rect'] } | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [dirty, setDirty] = useState(false)
  const [preview, setPreview] = useState(false)

  useEffect(() => {
    if (!supabase || !id) {
      setLoading(false)
      return
    }
    Promise.all([
      getDemo(supabase, id),
      getSandboxScreens(supabase, id),
      getSandboxLinkmap(supabase, id),
    ])
      .then(([d, scr, lm]) => {
        // DemoWithSteps is a superset of Demo; sandbox demos have no demo_steps.
        if (d) setDemo(d)
        setScreens(scr)
        setInteractions(lm)
      })
      .finally(() => setLoading(false))
  }, [id])

  const screen = screens[activeIndex]
  const blobs = useSandboxPreload(useMemo(() => screens.map((s) => s.html_url), [screens]))

  const patchMeta = useCallback((patch: Partial<Demo>) => {
    setDemo((prev) => (prev ? { ...prev, ...patch } : prev))
    setDirty(true)
  }, [])

  const selectScreen = useCallback((i: number) => {
    setActiveIndex(i)
    setEditing(null)
    setLinking(null)
  }, [])

  const renameScreen = useCallback((screenId: string, label: string) => {
    setScreens((prev) => prev.map((s) => (s.id === screenId ? { ...s, label } : s)))
    setDirty(true)
  }, [])

  const reorderScreen = useCallback((index: number, delta: number) => {
    setScreens((prev) => {
      const j = index + delta
      if (j < 0 || j >= prev.length) return prev
      const next = [...prev]
      ;[next[index], next[j]] = [next[j], next[index]]
      return next
    })
    setActiveIndex((cur) => (cur === index ? index + delta : cur))
    setDirty(true)
  }, [])

  const removeScreen = useCallback(
    async (index: number) => {
      const target = screens[index]
      if (!target) return
      setScreens((prev) => prev.filter((_, i) => i !== index))
      setActiveIndex((cur) => Math.max(0, cur >= index ? cur - 1 : cur))
      setDirty(true)
      if (supabase) await deleteSandboxScreen(supabase, target.id).catch(() => {})
    },
    [screens],
  )

  // Apply a text override to the active screen and re-apply live in the frame.
  const setEdit = useCallback(
    (selector: string, text: string) => {
      if (!screen) return
      setScreens((prev) =>
        prev.map((s) => (s.id === screen.id ? { ...s, edits: { ...s.edits, [selector]: text } } : s)),
      )
      setDirty(true)
    },
    [screen],
  )

  const removeEdit = useCallback(
    (selector: string) => {
      if (!screen) return
      setScreens((prev) =>
        prev.map((s) => {
          if (s.id !== screen.id) return s
          const next = { ...s.edits }
          delete next[selector]
          return { ...s, edits: next }
        }),
      )
      setDirty(true)
    },
    [screen],
  )

  // Wire an element to open a target screen as an overlay (dropdown/popover feel).
  const setInteraction = useCallback(
    (selector: string, targetScreenId: string) => {
      if (!screen) return
      setInteractions((prev) => ({
        ...prev,
        [screen.id]: { ...prev[screen.id], [selector]: { type: 'overlay', target: targetScreenId } },
      }))
      setDirty(true)
    },
    [screen],
  )

  const removeInteraction = useCallback(
    (selector: string) => {
      if (!screen) return
      setInteractions((prev) => {
        const forScreen = { ...prev[screen.id] }
        delete forScreen[selector]
        return { ...prev, [screen.id]: forScreen }
      })
      setDirty(true)
    },
    [screen],
  )

  // Move a screen to the front so it's the demo's entry point (free-roam start).
  const setStart = useCallback((index: number) => {
    setScreens((prev) => {
      if (index <= 0 || index >= prev.length) return prev
      const next = [...prev]
      const [moved] = next.splice(index, 1)
      next.unshift(moved)
      return next
    })
    setActiveIndex(0)
    setDirty(true)
  }, [])

  // Click in the canvas: open the inline text editor (edit mode) or the interaction picker.
  const onFrameClick = useCallback(
    (c: SandboxClick) => {
      if (mode === 'edit') {
        if (!c.editable || !c.selector) return
        const current = screen?.edits[c.selector]
        setEditing({ selector: c.selector, value: current ?? c.text, rect: c.rect })
        setLinking(null)
      } else {
        if (!c.selector) return
        setLinking({ selector: c.selector, rect: c.rect })
        setEditing(null)
      }
    },
    [mode, screen],
  )

  const save = useCallback(async () => {
    if (!supabase || !demo) return
    setSaving(true)
    try {
      await updateDemo(supabase, demo.id, { title: demo.title, status: demo.status })
      await Promise.all(
        screens.map((s, i) => updateSandboxScreen(supabase!, s.id, { label: s.label, position: i, edits: s.edits })),
      )
      await saveSandboxLinkmap(supabase, demo.id, interactions)
      setDirty(false)
    } finally {
      setSaving(false)
    }
  }, [demo, screens, interactions])

  const currentInteractions = useMemo(() => (screen ? interactions[screen.id] || {} : {}), [interactions, screen])
  const labelFor = useCallback((sid: string) => screens.find((s) => s.id === sid)?.label || sid, [screens])
  // Canvas cue: outline wired (interaction) + edited elements on the active screen.
  const annotate = useMemo(
    () => ({ interactions: Object.keys(currentInteractions), edits: Object.keys(screen?.edits || {}) }),
    [currentInteractions, screen],
  )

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
          <SandboxPlayer screens={screens} interactions={interactions} />
        </div>
      </div>
    )
  }

  return (
    <div className="cs-app flex flex-col h-full" style={{ color: 'var(--text)' }}>
      {/* Top bar: mode toggle + preview */}
      <div className="flex items-center justify-between px-4 py-2" style={{ borderBottom: '1px solid var(--border)' }}>
        <div className="flex items-center gap-2">
          <button onClick={() => router.push('/studio/demos')} className="btn btn-ghost btn-sm">←</button>
          <span className="font-semibold truncate" style={{ color: 'var(--text)' }}>{demo.title}</span>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex rounded-lg overflow-hidden" style={{ border: '1px solid var(--border)' }}>
            {(['edit', 'link'] as Mode[]).map((m) => (
              <button
                key={m}
                onClick={() => { setMode(m); setEditing(null); setLinking(null) }}
                className="px-3 py-1.5 text-sm font-medium"
                style={{
                  background: mode === m ? 'var(--primary-soft)' : 'transparent',
                  color: mode === m ? 'var(--primary)' : 'var(--text-muted)',
                }}
              >
                {m === 'edit' ? t('studio.sbxEditText') : t('studio.sbxInteractions')}
              </button>
            ))}
          </div>
          <button onClick={() => setPreview(true)} className="btn btn-soft btn-sm">{t('studio.sbxPreview')}</button>
        </div>
      </div>

      <div className="flex flex-1 min-h-0">
        {/* Left: screen rail */}
        <div className="w-72 shrink-0 h-full overflow-y-auto p-3" style={{ borderRight: '1px solid var(--border)', background: 'var(--panel)' }}>
          <div className="text-xs font-semibold mb-2" style={{ color: 'var(--text-muted)' }}>{t('studio.sbxScreens')}</div>
          {screens.length === 0 ? (
            <div className="text-sm mt-4" style={{ color: 'var(--text-muted)' }}>
              <p>{t('studio.sbxNoScreens')}</p>
              <p className="mt-2 text-xs">{t('studio.sbxCaptureHint')}</p>
            </div>
          ) : (
            <ul className="flex flex-col gap-1.5">
              {screens.map((s, i) => (
                <li
                  key={s.id}
                  className="group rounded-lg px-2.5 py-2 cursor-pointer flex items-center gap-2"
                  style={{
                    background: i === activeIndex ? 'var(--primary-soft)' : 'var(--surface)',
                    border: i === activeIndex ? '1px solid var(--primary-border)' : '1px solid transparent',
                  }}
                  onClick={() => selectScreen(i)}
                >
                  {i === 0 ? (
                    <span
                      className="text-[9px] font-bold uppercase tracking-wide shrink-0 px-1 rounded"
                      style={{ color: 'var(--primary-ink)', background: 'var(--primary-soft)' }}
                      title={t('studio.sbxStartHint')}
                    >
                      {t('studio.sbxStart')}
                    </span>
                  ) : (
                    <span className="text-xs tabular-nums shrink-0" style={{ color: 'var(--text-dim)' }}>{i + 1}</span>
                  )}
                  <input
                    value={s.label}
                    onChange={(e) => renameScreen(s.id, e.target.value)}
                    onClick={(e) => e.stopPropagation()}
                    className="flex-1 min-w-0 bg-transparent text-sm outline-none"
                    style={{ color: 'var(--text)' }}
                  />
                  <span className="hidden group-hover:flex items-center gap-1 shrink-0">
                    {i !== 0 && (
                      <button onClick={(e) => { e.stopPropagation(); setStart(i) }} title={t('studio.sbxMakeStart')} className="text-xs px-1" style={{ color: 'var(--text-muted)' }}>★</button>
                    )}
                    <button onClick={(e) => { e.stopPropagation(); reorderScreen(i, -1) }} title={t('studio.sbxMoveUp')} className="text-xs px-1" style={{ color: 'var(--text-muted)' }}>↑</button>
                    <button onClick={(e) => { e.stopPropagation(); reorderScreen(i, 1) }} title={t('studio.sbxMoveDown')} className="text-xs px-1" style={{ color: 'var(--text-muted)' }}>↓</button>
                    <button onClick={(e) => { e.stopPropagation(); removeScreen(i) }} title={t('studio.sbxRemove')} className="text-xs px-1" style={{ color: '#e11d48' }}>✕</button>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Center: iframe canvas with click-to-edit / click-to-link overlays */}
        <div className="flex-1 min-w-0 h-full relative" style={{ background: 'var(--bg)' }}>
          {screen ? (
            <>
              <SandboxFrame
                htmlUrl={screen.html_url}
                src={blobs[screen.html_url]}
                edits={screen.edits}
                annotate={annotate}
                onClick={onFrameClick}
                className="absolute inset-0 h-full w-full"
                style={{ border: 'none' }}
              />
              {/* Hint banner */}
              <div
                className="absolute left-1/2 top-3 -translate-x-1/2 px-3 py-1.5 rounded-full text-xs pointer-events-none"
                style={{ background: 'var(--panel)', border: '1px solid var(--border)', color: 'var(--text-muted)', boxShadow: 'var(--sh-sm)' }}
              >
                {mode === 'edit' ? t('studio.sbxClickToEdit') : t('studio.sbxClickToLink')}
              </div>

              {/* Inline text editor positioned over the clicked element */}
              {editing && (
                <div
                  className="absolute z-30 flex items-center gap-1 p-1 rounded-lg"
                  style={{
                    left: editing.rect.x,
                    top: editing.rect.y,
                    minWidth: Math.max(editing.rect.w, 160),
                    background: 'var(--panel)',
                    border: '1px solid var(--primary-border)',
                    boxShadow: 'var(--sh-md)',
                  }}
                >
                  <input
                    autoFocus
                    value={editing.value}
                    onChange={(e) => setEditing({ ...editing, value: e.target.value })}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') { setEdit(editing.selector, editing.value); setEditing(null) }
                      if (e.key === 'Escape') setEditing(null)
                    }}
                    className="input flex-1 min-w-0 text-sm"
                    style={{ height: 30 }}
                  />
                  <button className="btn btn-primary btn-sm" onClick={() => { setEdit(editing.selector, editing.value); setEditing(null) }}>{t('studio.sbxSave')}</button>
                  <button className="btn btn-ghost btn-sm" onClick={() => setEditing(null)}>{t('studio.sbxCancel')}</button>
                </div>
              )}

              {/* Link target picker positioned over the clicked element */}
              {linking && (
                <div
                  className="absolute z-30 p-2 rounded-lg w-56"
                  style={{
                    left: linking.rect.x,
                    top: linking.rect.y,
                    background: 'var(--panel)',
                    border: '1px solid var(--primary-border)',
                    boxShadow: 'var(--sh-md)',
                  }}
                >
                  <div className="text-xs font-semibold mb-1.5" style={{ color: 'var(--text-muted)' }}>{t('studio.sbxPickTarget')}</div>
                  <div className="flex flex-col gap-1 max-h-48 overflow-y-auto">
                    {screens.filter((s) => s.id !== screen.id).map((s) => (
                      <button
                        key={s.id}
                        onClick={() => { setInteraction(linking.selector, s.id); setLinking(null) }}
                        className="text-left text-sm px-2 py-1.5 rounded-md"
                        style={{ background: 'var(--surface)', color: 'var(--text)' }}
                      >
                        {s.label}
                      </button>
                    ))}
                  </div>
                  <button className="btn btn-ghost btn-sm mt-1 w-full" onClick={() => setLinking(null)}>{t('studio.sbxCancel')}</button>
                </div>
              )}
            </>
          ) : (
            <div className="flex items-center justify-center h-full text-sm" style={{ color: 'var(--text-muted)' }}>{t('studio.sbxNoScreens')}</div>
          )}
        </div>

        {/* Right: edits + links + publish */}
        <div className="w-80 shrink-0 h-full flex flex-col" style={{ borderLeft: '1px solid var(--border)', background: 'var(--panel)' }}>
          <div className="flex-1 min-h-0 overflow-y-auto p-4 flex flex-col gap-5">
            {screen && (
              <>
                <div>
                  <div className="text-xs font-semibold mb-1" style={{ color: 'var(--text-muted)' }}>{t('studio.sbxScreenName')}</div>
                  <input className="input w-full text-sm" value={screen.label} onChange={(e) => renameScreen(screen.id, e.target.value)} />
                  {screen.base_url && (
                    <div className="text-xs mt-2 truncate" style={{ color: 'var(--text-dim)' }} title={screen.base_url}>
                      {t('studio.sbxOriginalUrl')}: {screen.base_url}
                    </div>
                  )}
                </div>

                <div>
                  <div className="text-xs font-semibold mb-1.5" style={{ color: 'var(--text-muted)' }}>{t('studio.sbxEdits')}</div>
                  {Object.keys(screen.edits).length === 0 ? (
                    <div className="text-xs" style={{ color: 'var(--text-dim)' }}>{t('studio.sbxNoEdits')}</div>
                  ) : (
                    <ul className="flex flex-col gap-1.5">
                      {Object.entries(screen.edits).map(([selector, text]) => (
                        <li key={selector} className="flex items-center gap-2 text-sm px-2 py-1.5 rounded-md" style={{ background: 'var(--surface)' }}>
                          <span className="flex-1 min-w-0 truncate" title={selector}>{text || '—'}</span>
                          <button onClick={() => removeEdit(selector)} className="text-xs shrink-0" style={{ color: '#e11d48' }} title={t('studio.sbxRemove')}>✕</button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                <div>
                  <div className="text-xs font-semibold mb-1.5" style={{ color: 'var(--text-muted)' }}>{t('studio.sbxInteractions')}</div>
                  {Object.keys(currentInteractions).length === 0 ? (
                    <div className="text-xs" style={{ color: 'var(--text-dim)' }}>{t('studio.sbxNoInteractions')}</div>
                  ) : (
                    <ul className="flex flex-col gap-1.5">
                      {Object.entries(currentInteractions).map(([selector, value]) => {
                        const it = asInteraction(value)
                        return (
                          <li key={selector} className="flex items-center gap-2 text-sm px-2 py-1.5 rounded-md" style={{ background: 'var(--surface)' }}>
                            <span className="flex-1 min-w-0 truncate" title={selector}>↗ {labelFor(it.target)}</span>
                            <button onClick={() => removeInteraction(selector)} className="text-xs shrink-0" style={{ color: '#e11d48' }} title={t('studio.sbxRemove')}>✕</button>
                          </li>
                        )
                      })}
                    </ul>
                  )}
                </div>
              </>
            )}
          </div>
          <div className="p-4" style={{ borderTop: '1px solid var(--border)' }}>
            <DemoPublishBar demo={demo} saving={saving} dirty={dirty} onChange={patchMeta} onSave={save} />
          </div>
        </div>
      </div>
    </div>
  )
}
