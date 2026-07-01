'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams, useRouter } from 'next/navigation'
import { useTranslation } from 'react-i18next'
import { supabase } from '@/lib/supabase'
import { deleteDemo, getDemo, updateDemo } from '@/lib/studio/demo-service'
import {
  getSandboxScreens,
  getSandboxLinkmap,
  updateSandboxScreen,
  deleteSandboxScreen,
  saveSandboxLinkmap,
} from '@/lib/studio/sandbox-service'
import { uploadSandboxScreen } from '@/lib/studio/storage'
import { useOrg } from '@/lib/org-context'
import { useStudioAuth } from '@/components/studio/StudioAuthGate'
import type { Demo } from '@/lib/studio/types'
import { asInteraction } from '@/lib/studio/sandbox-types'
import type { SandboxScreen, InteractionMap, Interaction } from '@/lib/studio/sandbox-types'
import {
  buildCueStyle,
  injectBeforeBodyEnd,
  parseHtml,
  serializeDoc,
  applyDelete,
  applyBlur,
  blurredSelectors,
  parentSelector,
  describeElement,
} from '@/lib/studio/sandbox-dom'
import DemoPublishBar from '@/components/studio/editor/DemoPublishBar'
import SandboxFrame, { type SandboxClick } from '@/components/studio/sandbox/SandboxFrame'
import SandboxPlayer from '@/components/studio/sandbox/SandboxPlayer'
import EditorCaptureOverlay from '@/components/studio/capture/EditorCaptureOverlay'

type Mode = 'edit' | 'interactions'
type Rect = SandboxClick['rect']

// Editor for demo_type === 'sandbox'. Edit mode: click any element to edit its text,
// blur it, or delete it (delete/blur are baked into the captured HTML and re-uploaded
// on save). Interactions mode: wire an element to open another screen, in place or as
// an overlay. Wired/edited elements are cued (outline + hover tooltip) via a stylesheet
// injected into the editor's display copy only.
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
  const [htmlText, setHtmlText] = useState<Record<string, string>>({})
  const [activeIndex, setActiveIndex] = useState(0)
  const [mode, setMode] = useState<Mode>('interactions')
  const [selection, setSelection] = useState<{ selector: string; rect: Rect } | null>(null)
  const [editingText, setEditingText] = useState<{ selector: string; value: string } | null>(null)
  const [linking, setLinking] = useState<{ selector: string; rect: Rect } | null>(null)
  const [linkType, setLinkType] = useState<Interaction['type']>('navigate')
  const [displaySrc, setDisplaySrc] = useState<string | undefined>(undefined)
  const [rev, setRev] = useState(0)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [dirty, setDirty] = useState(false)
  const [preview, setPreview] = useState(false)
  // Capture landing (extension-only for sandbox). Opened by "Capture Now" via
  // ?capture=1; screens are captured by the browser extension, not this overlay.
  const [captureOpen, setCaptureOpen] = useState(() => params.get('capture') === '1')

  const docsRef = useRef<Record<string, Document>>({})
  const changedRef = useRef<Set<string>>(new Set())
  const canvasRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!supabase || !id) {
      setLoading(false)
      return
    }
    Promise.all([getDemo(supabase, id), getSandboxScreens(supabase, id), getSandboxLinkmap(supabase, id)])
      .then(async ([d, scr, lm]) => {
        if (d) setDemo(d)
        setScreens(scr)
        setInteractions(lm)
        const texts = await Promise.all(
          scr.map(async (s) => {
            try {
              const r = await fetch(s.html_url)
              return [s.id, r.ok ? await r.text() : ''] as const
            } catch {
              return [s.id, ''] as const
            }
          }),
        )
        setHtmlText(Object.fromEntries(texts))
      })
      .finally(() => setLoading(false))
  }, [id])

  const screen = screens[activeIndex]

  const clearOverlays = useCallback(() => {
    setSelection(null)
    setEditingText(null)
    setLinking(null)
  }, [])

  // Parse the active screen's HTML once (lazily) so it can be cued + mutated.
  useEffect(() => {
    if (!screen) return
    if (!docsRef.current[screen.id] && htmlText[screen.id]) {
      docsRef.current[screen.id] = parseHtml(htmlText[screen.id])
      setRev((r) => r + 1)
    }
  }, [screen, htmlText])

  const currentInteractions = useMemo(() => (screen ? interactions[screen.id] || {} : {}), [interactions, screen])
  const labelFor = useCallback((sid: string) => screens.find((s) => s.id === sid)?.label || sid, [screens])

  // Editor-only cue stylesheet (outlines + hover tooltip + selection).
  const cueStyle = useMemo(
    () =>
      buildCueStyle({
        wired: Object.entries(currentInteractions).map(([selector, val]) => ({
          selector,
          label: labelFor(asInteraction(val).target),
        })),
        edited: Object.keys(screen?.edits || {}),
        selection: selection?.selector ?? null,
      }),
    [currentInteractions, screen, selection, labelFor],
  )

  // Build the display blob = captured HTML (from the parsed doc) + cue stylesheet.
  useEffect(() => {
    if (!screen) {
      setDisplaySrc(undefined)
      return
    }
    const doc = docsRef.current[screen.id]
    if (!doc) {
      setDisplaySrc(undefined)
      return
    }
    const html = injectBeforeBodyEnd(serializeDoc(doc), cueStyle)
    const url = URL.createObjectURL(new Blob([html], { type: 'text/html' }))
    setDisplaySrc(url)
    return () => URL.revokeObjectURL(url)
  }, [screen, cueStyle, rev])

  const patchMeta = useCallback((patch: Partial<Demo>) => {
    setDemo((prev) => (prev ? { ...prev, ...patch } : prev))
    setDirty(true)
  }, [])

  const selectScreen = useCallback((i: number) => {
    setActiveIndex(i)
    setSelection(null)
    setEditingText(null)
    setLinking(null)
  }, [])

  // Back from the capture landing: a sandbox demo with no captured screens is an
  // abandoned draft, so delete it and return to the New Demo page.
  const onAbandonCapture = useCallback(async () => {
    if (screens.length === 0 && supabase && demo) {
      await deleteDemo(supabase, demo.id)
      router.push('/studio/record')
      return
    }
    setCaptureOpen(false)
    if (id && params.get('capture')) router.replace(`/studio/edit?id=${id}`)
  }, [screens.length, demo, id, params, router])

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

  // ── text edits (runtime overrides) ──
  const setEdit = useCallback(
    (selector: string, text: string) => {
      if (!screen) return
      setScreens((prev) => prev.map((s) => (s.id === screen.id ? { ...s, edits: { ...s.edits, [selector]: text } } : s)))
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

  // ── structural ops (baked into the HTML) ──
  const mutateDoc = useCallback(
    (fn: (doc: Document) => boolean) => {
      if (!screen) return
      const doc = docsRef.current[screen.id]
      if (!doc) return
      if (fn(doc)) {
        changedRef.current.add(screen.id)
        setDirty(true)
        setRev((r) => r + 1)
      }
    },
    [screen],
  )
  const deleteSelected = useCallback(() => {
    if (!selection) return
    mutateDoc((doc) => applyDelete(doc, selection.selector))
    clearOverlays()
  }, [selection, mutateDoc, clearOverlays])
  const blurSelected = useCallback(
    (on: boolean) => {
      if (!selection) return
      mutateDoc((doc) => applyBlur(doc, selection.selector, on))
    },
    [selection, mutateDoc],
  )
  const expandSelection = useCallback(() => {
    if (!selection || !screen) return
    const doc = docsRef.current[screen.id]
    if (!doc) return
    const parent = parentSelector(doc, selection.selector)
    if (parent) {
      setSelection({ selector: parent, rect: selection.rect })
      setEditingText(null)
    }
  }, [selection, screen])

  // ── interactions ──
  const setInteraction = useCallback(
    (selector: string, target: string, type: Interaction['type']) => {
      if (!screen) return
      setInteractions((prev) => ({ ...prev, [screen.id]: { ...prev[screen.id], [selector]: { type, target } } }))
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

  const onFrameClick = useCallback(
    (c: SandboxClick) => {
      if (!c.selector) return
      if (mode === 'edit') {
        setSelection({ selector: c.selector, rect: c.rect })
        setEditingText(c.editable ? { selector: c.selector, value: screen?.edits[c.selector] ?? c.text } : null)
        setLinking(null)
      } else {
        setLinking({ selector: c.selector, rect: c.rect })
        setSelection(null)
        setEditingText(null)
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
      // Re-upload screens whose HTML was structurally edited (delete / blur).
      if (user) {
        for (const sid of Array.from(changedRef.current)) {
          const doc = docsRef.current[sid]
          if (!doc) continue
          const blob = new Blob([serializeDoc(doc)], { type: 'text/html' })
          await uploadSandboxScreen(supabase, user, demo.id, sid, blob)
        }
      }
      changedRef.current.clear()
      setDirty(false)
    } finally {
      setSaving(false)
    }
  }, [demo, screens, interactions, user])

  // Position a popover near the clicked element, clamped to the canvas width.
  const popoverPos = useCallback((rect: Rect, width = 240) => {
    const cw = canvasRef.current?.clientWidth ?? 1200
    return { left: Math.max(8, Math.min(rect.x, cw - width - 8)), top: Math.max(8, rect.y) }
  }, [])

  const activeDoc = screen ? docsRef.current[screen.id] : null
  const blurs = useMemo(() => (activeDoc ? blurredSelectors(activeDoc) : []), [activeDoc, rev])
  const selectionBlurred = !!(selection && activeDoc && activeDoc.querySelector(`${selection.selector}[data-sbx-blur]`))
  const htmlByUrl = useMemo(() => {
    const m: Record<string, string> = {}
    screens.forEach((s) => {
      const doc = docsRef.current[s.id]
      m[s.html_url] = doc ? serializeDoc(doc) : htmlText[s.id] || ''
    })
    return m
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [screens, htmlText, rev])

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
          <SandboxPlayer screens={screens} interactions={interactions} htmlByUrl={htmlByUrl} />
        </div>
      </div>
    )
  }

  return (
    <div className="cs-app relative flex flex-col h-full" style={{ color: 'var(--text)' }}>
      {/* Top bar: mode toggle + preview */}
      <div className="flex items-center justify-between px-4 py-2" style={{ borderBottom: '1px solid var(--border)' }}>
        <div className="flex items-center gap-2">
          <button onClick={() => router.push('/studio/demos')} className="btn btn-ghost btn-sm">←</button>
          <input
            value={demo.title}
            onChange={(e) => patchMeta({ title: e.target.value })}
            className="font-semibold bg-transparent outline-none"
            style={{ width: 230, padding: '6px 8px', borderRadius: 8, color: 'var(--text)' }}
            aria-label={t('studio.demoTitle')}
          />
        </div>
        <div className="flex items-center gap-2">
          <div className="flex rounded-lg overflow-hidden" style={{ border: '1px solid var(--border)' }}>
            {(['interactions', 'edit'] as Mode[]).map((m) => (
              <button
                key={m}
                onClick={() => { setMode(m); clearOverlays() }}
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
        <div className="w-72 shrink-0 h-full flex flex-col" style={{ borderRight: '1px solid var(--border)', background: 'var(--panel)' }}>
          <div className="flex-1 min-h-0 overflow-y-auto p-3">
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
                    <span className="text-[9px] font-bold uppercase tracking-wide shrink-0 px-1 rounded" style={{ color: 'var(--primary-ink)', background: 'var(--primary-soft)' }} title={t('studio.sbxStartHint')}>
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
                    {i !== 0 && <button onClick={(e) => { e.stopPropagation(); setStart(i) }} title={t('studio.sbxMakeStart')} className="text-xs px-1" style={{ color: 'var(--text-muted)' }}>★</button>}
                    <button onClick={(e) => { e.stopPropagation(); reorderScreen(i, -1) }} title={t('studio.sbxMoveUp')} className="text-xs px-1" style={{ color: 'var(--text-muted)' }}>↑</button>
                    <button onClick={(e) => { e.stopPropagation(); reorderScreen(i, 1) }} title={t('studio.sbxMoveDown')} className="text-xs px-1" style={{ color: 'var(--text-muted)' }}>↓</button>
                    <button onClick={(e) => { e.stopPropagation(); removeScreen(i) }} title={t('studio.sbxRemove')} className="text-xs px-1" style={{ color: '#e11d48' }}>✕</button>
                  </span>
                </li>
              ))}
            </ul>
          )}
          </div>

          {/* Add new step — sandbox captures are added via the browser extension. */}
          <div className="p-3" style={{ borderTop: '1px solid var(--border)' }}>
            <button
              onClick={() => setCaptureOpen(true)}
              title={t('studio.sbxAddStepHint')}
              className="w-full flex items-center justify-center gap-2 py-3 rounded-xl text-sm font-bold text-white"
              style={{ background: 'var(--primary)', boxShadow: 'var(--sh-primary)' }}
            >
              <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12h14M12 5v14" /></svg>
              {t('studio.addStep')}
            </button>
          </div>
        </div>

        {/* Center: iframe canvas + contextual popovers */}
        <div ref={canvasRef} className="flex-1 min-w-0 h-full relative" style={{ background: 'var(--bg)' }}>
          {screen && displaySrc ? (
            <>
              <SandboxFrame
                htmlUrl={screen.html_url}
                src={displaySrc}
                edits={screen.edits}
                onClick={onFrameClick}
                className="absolute inset-0 h-full w-full"
                style={{ border: 'none' }}
              />
              <div
                className="absolute left-1/2 top-3 -translate-x-1/2 px-3 py-1.5 rounded-full text-xs pointer-events-none"
                style={{ background: 'var(--panel)', border: '1px solid var(--border)', color: 'var(--text-muted)', boxShadow: 'var(--sh-sm)' }}
              >
                {mode === 'edit' ? t('studio.sbxClickToEditEl') : t('studio.sbxClickToLink')}
              </div>

              {/* Edit-mode element popover: text + delete/blur/expand */}
              {mode === 'edit' && selection && (
                <div
                  className="absolute z-30 p-2 rounded-lg"
                  style={{ ...popoverPos(selection.rect, 280), width: 280, background: 'var(--panel)', border: '1px solid var(--primary-border)', boxShadow: 'var(--sh-md)' }}
                >
                  <div className="text-[11px] mb-1.5 truncate" style={{ color: 'var(--text-dim)' }} title={selection.selector}>
                    {activeDoc ? describeElement(activeDoc, selection.selector) : selection.selector}
                  </div>
                  {editingText && (
                    <div className="flex items-center gap-1 mb-2">
                      <input
                        autoFocus
                        value={editingText.value}
                        onChange={(e) => setEditingText({ ...editingText, value: e.target.value })}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') { setEdit(editingText.selector, editingText.value); clearOverlays() }
                          if (e.key === 'Escape') clearOverlays()
                        }}
                        className="input flex-1 min-w-0 text-sm"
                        style={{ height: 30 }}
                      />
                      <button className="btn btn-primary btn-sm" onClick={() => { setEdit(editingText.selector, editingText.value); clearOverlays() }}>{t('studio.sbxSave')}</button>
                    </div>
                  )}
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <button className="btn btn-soft btn-sm" onClick={expandSelection} title={t('studio.sbxExpandHint')}>⤴ {t('studio.sbxExpand')}</button>
                    <button className="btn btn-soft btn-sm" onClick={() => blurSelected(!selectionBlurred)}>{selectionBlurred ? t('studio.sbxUnblur') : t('studio.sbxBlur')}</button>
                    <button className="btn btn-sm" style={{ background: '#e11d48', color: '#fff' }} onClick={deleteSelected} title={t('studio.sbxDeleteNote')}>{t('studio.sbxDelete')}</button>
                    <button className="btn btn-ghost btn-sm ml-auto" onClick={clearOverlays}>{t('studio.sbxCancel')}</button>
                  </div>
                </div>
              )}

              {/* Interactions-mode wiring popover: type + target screen */}
              {mode === 'interactions' && linking && (
                <div
                  className="absolute z-30 p-2 rounded-lg"
                  style={{ ...popoverPos(linking.rect, 230), width: 230, background: 'var(--panel)', border: '1px solid var(--primary-border)', boxShadow: 'var(--sh-md)' }}
                >
                  <div className="flex rounded-md overflow-hidden mb-2" style={{ border: '1px solid var(--border)' }}>
                    {(['navigate', 'overlay'] as Interaction['type'][]).map((tp) => (
                      <button
                        key={tp}
                        onClick={() => setLinkType(tp)}
                        className="flex-1 px-2 py-1 text-xs font-medium"
                        style={{ background: linkType === tp ? 'var(--primary-soft)' : 'transparent', color: linkType === tp ? 'var(--primary)' : 'var(--text-muted)' }}
                      >
                        {tp === 'navigate' ? t('studio.sbxInPlace') : t('studio.sbxOverlay')}
                      </button>
                    ))}
                  </div>
                  <div className="text-xs font-semibold mb-1.5" style={{ color: 'var(--text-muted)' }}>{t('studio.sbxPickTarget')}</div>
                  <div className="flex flex-col gap-1 max-h-48 overflow-y-auto">
                    {screens.filter((s) => s.id !== screen.id).map((s) => (
                      <button
                        key={s.id}
                        onClick={() => { setInteraction(linking.selector, s.id, linkType); setLinking(null) }}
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
            <div className="flex items-center justify-center h-full text-sm" style={{ color: 'var(--text-muted)' }}>
              {screen ? t('common.loading') : t('studio.sbxNoScreens')}
            </div>
          )}
        </div>

        {/* Right: details + edits + blurs + interactions + publish */}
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

                <Section title={t('studio.sbxEdits')} empty={Object.keys(screen.edits).length === 0} emptyText={t('studio.sbxNoEdits')}>
                  {Object.entries(screen.edits).map(([selector, text]) => (
                    <Row key={selector} label={text || '—'} title={selector} onRemove={() => removeEdit(selector)} removeTitle={t('studio.sbxRemove')} />
                  ))}
                </Section>

                <Section title={t('studio.sbxBlurred')} empty={blurs.length === 0} emptyText={t('studio.sbxNoBlurred')}>
                  {blurs.map((selector) => (
                    <Row key={selector} label={activeDoc ? describeElement(activeDoc, selector) : selector} title={selector} onRemove={() => mutateDoc((doc) => applyBlur(doc, selector, false))} removeTitle={t('studio.sbxUnblur')} />
                  ))}
                </Section>

                <Section title={t('studio.sbxInteractions')} empty={Object.keys(currentInteractions).length === 0} emptyText={t('studio.sbxNoInteractions')}>
                  {Object.entries(currentInteractions).map(([selector, value]) => {
                    const it = asInteraction(value)
                    return (
                      <Row
                        key={selector}
                        label={`${it.type === 'overlay' ? '▢' : '↗'} ${labelFor(it.target)}`}
                        title={selector}
                        onRemove={() => removeInteraction(selector)}
                        removeTitle={t('studio.sbxRemove')}
                      />
                    )
                  })}
                </Section>
              </>
            )}
          </div>
          <div className="p-4" style={{ borderTop: '1px solid var(--border)' }}>
            <DemoPublishBar demo={demo} saving={saving} dirty={dirty} onChange={patchMeta} onSave={save} />
          </div>
        </div>
      </div>

      {captureOpen && user && (
        <EditorCaptureOverlay
          demo={demo}
          user={user}
          startPosition={screens.length}
          onCaptured={() => setCaptureOpen(false)}
          onAbandon={onAbandonCapture}
        />
      )}
    </div>
  )
}

function Section({ title, empty, emptyText, children }: { title: string; empty: boolean; emptyText: string; children: React.ReactNode }) {
  return (
    <div>
      <div className="text-xs font-semibold mb-1.5" style={{ color: 'var(--text-muted)' }}>{title}</div>
      {empty ? (
        <div className="text-xs" style={{ color: 'var(--text-dim)' }}>{emptyText}</div>
      ) : (
        <ul className="flex flex-col gap-1.5">{children}</ul>
      )}
    </div>
  )
}

function Row({ label, title, onRemove, removeTitle }: { label: string; title: string; onRemove: () => void; removeTitle: string }) {
  return (
    <li className="flex items-center gap-2 text-sm px-2 py-1.5 rounded-md" style={{ background: 'var(--surface)' }}>
      <span className="flex-1 min-w-0 truncate" title={title}>{label}</span>
      <button onClick={onRemove} className="text-xs shrink-0" style={{ color: '#e11d48' }} title={removeTitle}>✕</button>
    </li>
  )
}
