'use client'

import { useState, useEffect, useCallback, useMemo, useRef, type ReactNode } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { useTranslation } from 'react-i18next'
import { supabase } from '@/lib/supabase'
import { useOrg } from '@/lib/org-context'
import { getDemo, updateDemo, errorMessage } from '@/lib/studio/demo-service'
import { listScreens, getLinkmap, saveLinkmap, saveScreenEdits, loadScreenHtml } from '@/lib/studio/replica-service'
import { instrumentReplicaHtml, type ScreenEdits, type ReplicaElementEdit } from '@/lib/studio/replica-instrument'
import type { Demo, ReplicaScreen, ReplicaVariable } from '@/lib/studio/types'

// Placeholder Chrome Web Store listing — shared with the New Demo page until the
// Replica extension is published.
const EXTENSION_STORE_URL = 'https://chrome.google.com/webstore'

type EditMode = 'content' | 'guide' | 'mask' | 'links'
interface Selected { selector: string; tag: string; text: string }

/**
 * Replica Mode editor. Renders captured HTML screens in a sandboxed, instrumented
 * iframe: hover/click selects an element, and Content / Guide / Mask edits are
 * applied live (postMessage) and persisted per screen. Personalize variables are
 * stored on the demo link map and resolve bound elements across screens.
 */
export default function ReplicaEditor() {
  const { t } = useTranslation()
  const router = useRouter()
  const params = useSearchParams()
  const { canCreate, loading: orgLoading } = useOrg()
  const id = params.get('id')

  useEffect(() => {
    if (!orgLoading && !canCreate) router.replace('/studio/content')
  }, [orgLoading, canCreate, router])

  const [demo, setDemo] = useState<Demo | null>(null)
  const [screens, setScreens] = useState<ReplicaScreen[]>([])
  const [variables, setVariables] = useState<ReplicaVariable[]>([])
  const [editsByScreen, setEditsByScreen] = useState<Record<string, ScreenEdits>>({})
  // Link map: { screenId: { selector: targetScreenId } } — authored click-through
  // navigation, consumed by the published sandbox viewer.
  const [linkMap, setLinkMap] = useState<Record<string, Record<string, string>>>({})
  const [activeId, setActiveId] = useState<string | null>(null)
  // Captured HTML is fetched on demand (it can live in Storage, not on the row),
  // keyed by screen id. `undefined` = not yet loaded, `''` = loaded but empty.
  const [htmlByScreen, setHtmlByScreen] = useState<Record<string, string>>({})
  const [mode, setMode] = useState<EditMode>('content')
  const [selected, setSelected] = useState<Selected | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [dirty, setDirty] = useState(false)
  const [preview, setPreview] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const iframeRef = useRef<HTMLIFrameElement | null>(null)

  useEffect(() => {
    if (!supabase || !id) {
      setLoading(false)
      return
    }
    Promise.all([getDemo(supabase, id), listScreens(supabase, id), getLinkmap(supabase, id)])
      .then(([d, scr, lm]) => {
        if (d) {
          const { steps, ...meta } = d
          setDemo(meta)
        }
        setScreens(scr)
        setVariables(lm.variables)
        setLinkMap(lm.map ?? {})
        setEditsByScreen(Object.fromEntries(scr.map((s) => [s.id, (s.edits ?? {}) as ScreenEdits])))
        if (scr.length) setActiveId(scr[0].id)
      })
      .finally(() => setLoading(false))
  }, [id])

  const activeScreen = screens.find((s) => s.id === activeId) ?? null
  const activeEdits = (activeId && editsByScreen[activeId]) || {}
  const selectedEdit: ReplicaElementEdit = (selected && activeEdits[selected.selector]) || {}
  const activeHtml = (activeScreen && htmlByScreen[activeScreen.id]) ?? ''
  const htmlLoading = !!activeScreen && htmlByScreen[activeScreen.id] === undefined
  // Screenshot screens are a single image (captured as a fallback for apps the
  // HTML replica can't reproduce): text/variable editing doesn't apply, but
  // mask and guide overlays still work on any selected region.
  const isScreenshot = activeHtml.includes('data-replica-kind="screenshot"')

  const varMap = useMemo(() => Object.fromEntries(variables.map((v) => [v.id, v.value])), [variables])

  // Fetch the active screen's HTML on demand (it may live in Storage rather than
  // on the row) and cache it by screen id.
  useEffect(() => {
    if (!activeScreen || htmlByScreen[activeScreen.id] !== undefined) return
    let cancelled = false
    loadScreenHtml(activeScreen).then((html) => {
      if (!cancelled) setHtmlByScreen((prev) => ({ ...prev, [activeScreen.id]: html }))
    })
    return () => { cancelled = true }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeScreen?.id])

  // srcDoc is rebuilt only when the screen, its loaded HTML, or the mode changes;
  // live edits go over postMessage to avoid reloading the iframe (and losing the
  // selection).
  const srcDoc = useMemo(() => {
    if (!activeScreen || !activeHtml) return ''
    return instrumentReplicaHtml(activeHtml, {
      edits: activeEdits,
      variables: varMap,
      selectable: true,
      links: (activeId && linkMap[activeId]) || {},
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeScreen?.id, activeHtml, mode])

  // Receive selection events from the instrumented iframe.
  useEffect(() => {
    const onMsg = (e: MessageEvent) => {
      const m = e.data
      if (m?.type === 'replica:select') setSelected({ selector: m.selector, tag: m.tag, text: m.text })
    }
    window.addEventListener('message', onMsg)
    return () => window.removeEventListener('message', onMsg)
  }, [])

  const postToFrame = useCallback((msg: unknown) => {
    iframeRef.current?.contentWindow?.postMessage(msg, '*')
  }, [])

  // Merge a patch into the selected element's edit, apply it live, and mark dirty.
  const updateEdit = useCallback(
    (patch: ReplicaElementEdit) => {
      if (!activeId || !selected) return
      setEditsByScreen((prev) => {
        const screenEdits = { ...(prev[activeId] || {}) }
        const next = { ...(screenEdits[selected.selector] || {}), ...patch }
        screenEdits[selected.selector] = next
        postToFrame({ type: 'replica:apply', selector: selected.selector, edit: next })
        return { ...prev, [activeId]: screenEdits }
      })
      setDirty(true)
    },
    [activeId, selected, postToFrame],
  )

  const patchVar = useCallback((vid: string, p: Partial<ReplicaVariable>) => {
    setVariables((prev) => {
      const next = prev.map((v) => (v.id === vid ? { ...v, ...p } : v))
      postToFrame({ type: 'replica:vars', variables: Object.fromEntries(next.map((v) => [v.id, v.value])) })
      return next
    })
    setDirty(true)
  }, [postToFrame])

  // Set or clear the click-through link for the selected element on the active screen.
  const setLink = useCallback(
    (selector: string, targetId: string | null) => {
      if (!activeId) return
      setLinkMap((prev) => {
        const screenLinks = { ...(prev[activeId] || {}) }
        if (targetId) screenLinks[selector] = targetId
        else delete screenLinks[selector]
        const next = { ...prev, [activeId]: screenLinks }
        postToFrame({ type: 'replica:links', links: next[activeId] })
        return next
      })
      setDirty(true)
    },
    [activeId, postToFrame],
  )

  // Highlight wired links in the iframe while authoring them.
  useEffect(() => {
    postToFrame({ type: 'replica:highlight', on: mode === 'links' })
  }, [mode, activeId, postToFrame])

  const addVar = useCallback(() => {
    setVariables((prev) => {
      // Distinct default name so each variable is identifiable in the bind
      // dropdown and the list — otherwise every new one reads "New variable".
      const name = t('studio.rpVariableDefaultName', { n: prev.length + 1 })
      return [...prev, { id: crypto.randomUUID(), name, kind: 'text', value: '', places: 0 }]
    })
    setDirty(true)
  }, [t])

  const save = useCallback(async () => {
    if (!supabase || !demo) return
    setSaving(true)
    setError(null)
    try {
      await updateDemo(supabase, demo.id, { title: demo.title, status: demo.status })
      await saveLinkmap(supabase, demo.id, { variables, map: linkMap })
      await Promise.all(
        Object.entries(editsByScreen).map(([screenId, edits]) => saveScreenEdits(supabase!, screenId, edits)),
      )
      // Refresh the rail edit counts.
      setScreens((prev) => prev.map((s) => ({ ...s, edits: editsByScreen[s.id] ?? {} })))
      setDirty(false)
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setSaving(false)
    }
  }, [demo, variables, editsByScreen, linkMap])

  const publish = useCallback(async () => {
    if (!demo) return
    if (demo.status !== 'published') setDemo({ ...demo, status: 'published' })
    await save()
  }, [demo, save])

  const selectScreen = useCallback((sid: string) => {
    setActiveId(sid)
    setSelected(null)
  }, [])

  if (loading) return <div className="p-8 text-sm" style={{ color: 'var(--text-muted)' }}>{t('common.loading')}</div>
  if (!demo) {
    return (
      <div className="p-8 text-sm" style={{ color: 'var(--text-muted)' }}>
        {t('studio.demoNotFound')}{' '}
        <button onClick={() => router.push('/studio/demos')} style={{ color: 'var(--primary)' }}>{t('studio.backToDemos')}</button>
      </div>
    )
  }

  if (preview && activeScreen) {
    return (
      <div className="flex flex-col h-full">
        <div className="flex items-center justify-between px-4 py-2" style={{ borderBottom: '1px solid var(--border)' }}>
          <span className="font-semibold" style={{ color: 'var(--text)' }}>{demo.title} · {activeScreen.label}</span>
          <button onClick={() => setPreview(false)} className="px-3 py-1.5 rounded-md text-sm font-medium" style={{ background: 'var(--surface)', color: 'var(--text)', border: '1px solid var(--border)' }}>
            {t('studio.exitPreview')}
          </button>
        </div>
        <iframe
          title={activeScreen.label}
          srcDoc={instrumentReplicaHtml(activeHtml, { edits: activeEdits, variables: varMap, selectable: false })}
          sandbox="allow-scripts"
          className="flex-1 w-full"
          style={{ border: 'none', background: '#fff' }}
        />
      </div>
    )
  }

  const modeLabel = mode === 'content' ? t('studio.rpEditingContent') : mode === 'guide' ? t('studio.rpAddingGuides') : mode === 'links' ? t('studio.rpLinkingScreens') : t('studio.rpMaskingData')

  return (
    <div className="cs-app flex flex-col h-full" style={{ color: 'var(--text)', background: 'var(--panel-2)' }}>
      {/* Top bar */}
      <header className="flex items-center gap-3 px-4 shrink-0" style={{ height: 56, background: 'var(--panel)', borderBottom: '1px solid var(--border)', zIndex: 30 }}>
        <button onClick={() => router.push('/studio/demos')} className="flex items-center gap-1.5 text-sm font-bold" style={{ color: 'var(--text-muted)' }}>
          <Chevron /> {t('studio.navDemos')}
        </button>
        <Sep />
        <input
          value={demo.title}
          onChange={(e) => { setDemo({ ...demo, title: e.target.value }); setDirty(true) }}
          className="font-bold text-sm bg-transparent outline-none"
          style={{ width: 210, padding: '7px 8px', borderRadius: 8, color: 'var(--text)' }}
        />
        <TypeBadge label={t('studio.rpReplica')} />
        <SavedDot saving={saving} dirty={dirty} />
        <div className="flex-1" />
        <span className="inline-flex items-center gap-2" style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-muted)', padding: '6px 11px', borderRadius: 999, border: '1px solid var(--border)', background: 'var(--surface)' }}>
          <span style={{ width: 7, height: 7, borderRadius: 999, background: screens.length ? 'var(--green)' : 'var(--text-dim)' }} />
          {t('studio.rpCapturedVia', { count: screens.length })}
        </span>
        <a href={`/extension-auth/?id=${demo.id}`} className="btn btn-ghost btn-sm">{t('studio.rpRecapture')}</a>
        <Sep />
        <button onClick={() => setPreview(true)} disabled={!activeScreen} className="btn btn-ghost btn-sm">{t('studio.preview')}</button>
        <button onClick={publish} disabled={saving} className="btn btn-primary btn-sm">
          {saving ? t('studio.saving') : demo.status === 'published' ? t('studio.published') : t('studio.publish')}
        </button>
      </header>

      <div className="flex flex-1 min-h-0">
        {/* Screens rail */}
        <aside className="shrink-0 flex flex-col" style={{ width: 262, background: 'var(--panel)', borderRight: '1px solid var(--border)' }}>
          <div className="flex items-center px-4 pt-4 pb-3">
            <SecLabel>{t('studio.rpCapturedScreens')}</SecLabel>
            <div className="flex-1" />
            <span className="text-xs font-bold" style={{ color: 'var(--text-muted)' }}>{screens.length}</span>
          </div>
          <div className="flex-1 overflow-y-auto px-3.5 pb-3.5 flex flex-col gap-2">
            {screens.map((s, i) => {
              const sel = s.id === activeId
              const editCount = Object.keys(editsByScreen[s.id] ?? {}).length
              return (
                <button
                  key={s.id}
                  onClick={() => selectScreen(s.id)}
                  className="flex items-center gap-2.5 text-left rounded-xl"
                  style={{ background: sel ? 'var(--primary-softer)' : 'var(--panel)', border: `1.5px solid ${sel ? 'var(--primary)' : 'var(--border)'}`, padding: '9px 11px' }}
                >
                  <span className="shrink-0 grid place-items-center" style={{ width: 48, height: 32, borderRadius: 7, background: 'var(--surface)', border: '1px solid var(--border)', color: 'var(--text-dim)' }}>
                    <ScreenGlyph />
                  </span>
                  <span className="flex-1 min-w-0">
                    <span className="block text-[13px] font-bold truncate" style={{ color: sel ? 'var(--text)' : 'var(--text-muted)' }}>{s.label}</span>
                    <span className="block text-[11px]" style={{ color: 'var(--text-dim)' }}>
                      {editCount ? t('studio.rpEditCount', { count: editCount }) : t('studio.rpNoEdits')}
                    </span>
                  </span>
                  <span className="font-mono" style={{ fontSize: 9, fontWeight: 800, color: sel ? 'var(--primary-ink)' : 'var(--text-dim)', background: sel ? 'var(--primary-soft)' : 'var(--surface-hover)', padding: '2px 6px', borderRadius: 5 }}>{String(i + 1).padStart(2, '0')}</span>
                </button>
              )
            })}
          </div>
          <div className="p-3.5" style={{ borderTop: '1px solid var(--border)' }}>
            <div className="flex gap-2.5 items-start" style={{ fontSize: 11.5, color: 'var(--text-muted)', lineHeight: 1.45, background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 10, padding: '11px 12px' }}>
              <span>{t('studio.rpRailHint')}</span>
            </div>
          </div>
        </aside>

        {/* Canvas */}
        <main className="flex-1 min-w-0 relative flex items-center justify-center overflow-hidden" style={{ padding: '30px 34px' }}>
          {activeScreen ? (
            <>
              <div className="absolute z-20 inline-flex items-center gap-2" style={{ top: 18, left: '50%', transform: 'translateX(-50%)', fontSize: 12, fontWeight: 700, padding: '7px 13px', borderRadius: 999, background: '#141B29', color: '#fff', boxShadow: '0 12px 30px -10px rgba(0,0,0,0.5)' }}>
                <span style={{ width: 7, height: 7, borderRadius: 999, background: 'var(--primary)' }} />
                {t('studio.rpLiveReplica')} · {modeLabel}
              </div>
              {htmlLoading && (
                <div className="absolute inset-0 z-10 grid place-items-center" style={{ color: 'var(--text-muted)', fontSize: 13 }}>
                  {t('common.loading')}
                </div>
              )}
              <div className="w-full overflow-hidden" style={{ maxWidth: 940, background: 'var(--panel)', borderRadius: 14, boxShadow: '0 24px 64px -22px rgba(20,33,61,0.4)', border: '1px solid var(--border)' }}>
                <div className="flex items-center gap-2" style={{ padding: '11px 14px', borderBottom: '1px solid var(--border)', background: 'var(--surface)' }}>
                  <span style={{ width: 11, height: 11, borderRadius: 999, background: '#ef6a5e' }} />
                  <span style={{ width: 11, height: 11, borderRadius: 999, background: '#f5bd4f' }} />
                  <span style={{ width: 11, height: 11, borderRadius: 999, background: '#62c554' }} />
                  <span className="ml-2.5 font-mono truncate" style={{ flex: 1, maxWidth: 320, fontSize: 11.5, color: 'var(--text-dim)', background: 'var(--panel)', border: '1px solid var(--border)', borderRadius: 7, padding: '4px 10px' }}>{activeScreen.base_url || activeScreen.label}</span>
                </div>
                <iframe
                  key={`${activeScreen.id}:${mode}`}
                  ref={iframeRef}
                  title={activeScreen.label}
                  srcDoc={srcDoc}
                  sandbox="allow-scripts"
                  style={{ width: '100%', aspectRatio: '16/9', border: 'none', background: 'var(--bg)' }}
                />
              </div>
            </>
          ) : (
            <EmptyState demoId={demo.id} />
          )}
        </main>

        {/* Right panel */}
        <aside className="shrink-0 flex flex-col overflow-y-auto" style={{ width: 330, background: 'var(--panel)', borderLeft: '1px solid var(--border)' }}>
          <div style={{ padding: '15px 18px 16px', borderBottom: '1px solid var(--border)' }}>
            <SecLabel>{t('studio.rpEditMode')}</SecLabel>
            <div className="mt-2.5"><Seg
              value={mode}
              onChange={(v) => setMode(v as EditMode)}
              options={[{ value: 'content', label: t('studio.rpContent') }, { value: 'links', label: t('studio.rpLinks') }, { value: 'guide', label: t('studio.rpGuide') }, { value: 'mask', label: t('studio.rpMask') }]}
            /></div>
          </div>

          {!activeScreen ? (
            <div className="p-5 text-sm" style={{ color: 'var(--text-muted)' }}>{t('studio.rpSelectHint')}</div>
          ) : mode === 'content' ? (
            <>
              {isScreenshot && (
                <div style={{ margin: '16px 18px 0', fontSize: 11.5, color: 'var(--text-muted)', lineHeight: 1.5, background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 10, padding: '11px 13px' }}>
                  {t('studio.rpScreenshotHint')}
                </div>
              )}
              <div style={{ padding: '16px 18px', borderBottom: '1px solid var(--border)' }}>
                <div className="flex items-center gap-2 mb-2">
                  <SecLabel>{t('studio.rpSelectedElement')}</SecLabel>
                  {selected && <span className="ml-auto font-mono" style={{ fontSize: 10, fontWeight: 800, color: 'var(--text-dim)', background: 'var(--surface)', border: '1px solid var(--border)', padding: '2px 7px', borderRadius: 5 }}>&lt;{selected.tag}&gt;</span>}
                </div>
                {!selected ? (
                  <p style={{ fontSize: 12, color: 'var(--text-muted)', lineHeight: 1.5 }}>{t('studio.rpSelectHint')}</p>
                ) : (
                  <>
                    <FieldLabel>{t('studio.typeText')}</FieldLabel>
                    <textarea
                      className="input" rows={2} style={{ resize: 'none' }}
                      value={selectedEdit.bind ? (varMap[selectedEdit.bind] ?? '') : (selectedEdit.text ?? selected.text)}
                      disabled={!!selectedEdit.bind}
                      onChange={(e) => updateEdit({ text: e.target.value })}
                    />
                    <div className="mt-3">
                      <FieldLabel>{t('studio.rpBindVariable')}</FieldLabel>
                      <select className="input" value={selectedEdit.bind ?? ''} onChange={(e) => updateEdit({ bind: e.target.value || undefined })}>
                        <option value="">{t('studio.rpBindNone')}</option>
                        {variables.map((v) => <option key={v.id} value={v.id}>{v.value ? `${v.name} — ${v.value}` : v.name}</option>)}
                      </select>
                    </div>
                    <div className="flex flex-col gap-3 mt-3">
                      <Toggle on={!!selectedEdit.hidden} onClick={() => updateEdit({ hidden: !selectedEdit.hidden })} label={t('studio.rpHideOnPublish')} />
                      <Toggle on={!!selectedEdit.nonClickable} onClick={() => updateEdit({ nonClickable: !selectedEdit.nonClickable })} label={t('studio.rpNonClickable')} />
                    </div>
                  </>
                )}
              </div>

              {/* Personalize variables */}
              <div style={{ padding: '16px 18px' }}>
                <div className="flex items-center gap-2 mb-1.5">
                  <SecLabel>{t('studio.rpPersonalize')}</SecLabel>
                  <span className="ml-auto" style={{ fontSize: 11, fontWeight: 700, color: 'var(--primary-ink)', background: 'var(--primary-soft)', padding: '2px 8px', borderRadius: 999 }}>{t('studio.rpVariableCount', { count: variables.length })}</span>
                </div>
                <p className="mb-3.5" style={{ fontSize: 11.5, color: 'var(--text-muted)', lineHeight: 1.5 }}>{t('studio.rpPersonalizeHint')}</p>
                <div className="flex flex-col gap-3">
                  {variables.length === 0 && <p style={{ fontSize: 12, color: 'var(--text-dim)' }}>{t('studio.rpNoVariables')}</p>}
                  {variables.map((v) => (
                    <div key={v.id}>
                      <div className="flex items-center gap-2 mb-1.5">
                        <input value={v.name} onChange={(e) => patchVar(v.id, { name: e.target.value })} style={varTokStyle} />
                      </div>
                      <input className="input" value={v.value} onChange={(e) => patchVar(v.id, { value: e.target.value })} />
                    </div>
                  ))}
                </div>
                <button onClick={addVar} className="inline-flex items-center gap-1.5 mt-3" style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--primary-ink)' }}>+ {t('studio.rpNewVariable')}</button>
              </div>
            </>
          ) : mode === 'links' ? (
            <div style={{ padding: '16px 18px' }} className="flex flex-col gap-3.5">
              <SecLabel>{t('studio.rpLinkElement')}</SecLabel>
              {!selected ? (
                <p style={{ fontSize: 12, color: 'var(--text-muted)', lineHeight: 1.5 }}>{t('studio.rpSelectHint')}</p>
              ) : (
                <>
                  <FieldLabel>{t('studio.rpNavigateTo')}</FieldLabel>
                  <select
                    className="input"
                    value={(activeId && linkMap[activeId]?.[selected.selector]) || ''}
                    onChange={(e) => setLink(selected.selector, e.target.value || null)}
                  >
                    <option value="">{t('studio.rpLinkNone')}</option>
                    {screens.filter((s) => s.id !== activeId).map((s) => (
                      <option key={s.id} value={s.id}>{s.label}</option>
                    ))}
                  </select>
                </>
              )}
              <div className="flex gap-2.5 items-start" style={{ fontSize: 11.5, color: 'var(--text-muted)', lineHeight: 1.5, background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 10, padding: '11px 13px' }}>
                <span>{t('studio.rpLinkHint')}</span>
              </div>
              {!!(activeId && linkMap[activeId] && Object.keys(linkMap[activeId]).length) && (
                <div>
                  <SecLabel>{t('studio.rpLinksOnScreen')}</SecLabel>
                  <div className="flex flex-col gap-2 mt-2">
                    {Object.entries(linkMap[activeId]).map(([selector, targetId]) => (
                      <div key={selector} className="flex items-center gap-2" style={{ fontSize: 11.5, background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 8, padding: '7px 9px' }}>
                        <span className="font-mono truncate" style={{ flex: 1, color: 'var(--text-muted)' }}>{selector}</span>
                        <span style={{ color: 'var(--text-dim)' }}>→</span>
                        <span className="truncate" style={{ maxWidth: 96, color: 'var(--text)' }}>{screens.find((s) => s.id === targetId)?.label ?? targetId}</span>
                        <button onClick={() => setLink(selector, null)} style={{ color: 'var(--rose)', fontWeight: 700 }}>×</button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : mode === 'guide' ? (
            <div style={{ padding: '16px 18px' }} className="flex flex-col gap-3.5">
              <SecLabel>{t('studio.rpGuideElement')}</SecLabel>
              {!selected ? (
                <p style={{ fontSize: 12, color: 'var(--text-muted)', lineHeight: 1.5 }}>{t('studio.rpSelectHint')}</p>
              ) : (
                <>
                  <Seg
                    value={selectedEdit.guide?.kind ?? 'hotspot'}
                    onChange={(v) => updateEdit({ guide: { ...(selectedEdit.guide ?? {}), kind: v as 'hotspot' | 'tooltip' | 'modal' } })}
                    options={[{ value: 'hotspot', label: t('studio.elemHotspot') }, { value: 'tooltip', label: t('studio.elemTooltip') }, { value: 'modal', label: t('studio.typeMedia') }]}
                  />
                  <input className="input" placeholder={t('studio.stepTitle')} value={selectedEdit.guide?.title ?? ''} onChange={(e) => updateEdit({ guide: { kind: selectedEdit.guide?.kind ?? 'hotspot', ...selectedEdit.guide, title: e.target.value } })} />
                  <textarea className="input" rows={3} style={{ resize: 'none' }} placeholder={t('studio.tooltipPlaceholder')} value={selectedEdit.guide?.body ?? ''} onChange={(e) => updateEdit({ guide: { kind: selectedEdit.guide?.kind ?? 'hotspot', ...selectedEdit.guide, body: e.target.value } })} />
                  <Toggle on={!!selectedEdit.guide?.advance} onClick={() => updateEdit({ guide: { kind: selectedEdit.guide?.kind ?? 'hotspot', ...selectedEdit.guide, advance: !selectedEdit.guide?.advance } })} label={t('studio.clickToAdvance')} />
                  <div className="flex gap-2.5 items-start" style={{ fontSize: 11.5, color: 'var(--text-muted)', lineHeight: 1.5, background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 10, padding: '11px 13px' }}>
                    <span>{t('studio.rpGuideHint')}</span>
                  </div>
                </>
              )}
            </div>
          ) : (
            <div style={{ padding: '16px 18px' }} className="flex flex-col gap-3.5">
              <SecLabel>{t('studio.rpMaskRegion')}</SecLabel>
              {!selected ? (
                <p style={{ fontSize: 12, color: 'var(--text-muted)', lineHeight: 1.5 }}>{t('studio.rpSelectHint')}</p>
              ) : (
                <>
                  <p style={{ fontSize: 12, color: 'var(--text-muted)', lineHeight: 1.5 }}>{t('studio.rpMaskHint')}</p>
                  <Seg
                    value={selectedEdit.mask?.mode ?? 'blur'}
                    onChange={(v) => updateEdit({ mask: { ...(selectedEdit.mask ?? {}), mode: v as 'blur' | 'block' | 'replace' } })}
                    options={[{ value: 'blur', label: t('studio.rpBlur') }, { value: 'block', label: t('studio.rpBlock') }, { value: 'replace', label: t('studio.rpReplace') }]}
                  />
                  {selectedEdit.mask?.mode === 'replace' && (
                    <div>
                      <FieldLabel>{t('studio.rpReplacementText')}</FieldLabel>
                      <input className="input font-mono" value={selectedEdit.mask?.replacement ?? ''} onChange={(e) => updateEdit({ mask: { mode: 'replace', replacement: e.target.value } })} />
                    </div>
                  )}
                  {selectedEdit.mask && (
                    <button onClick={() => updateEdit({ mask: undefined })} className="text-left text-sm font-semibold" style={{ color: 'var(--rose)' }}>{t('studio.removeElement')}</button>
                  )}
                </>
              )}
            </div>
          )}

          <div className="p-4 mt-auto" style={{ borderTop: '1px solid var(--border)' }}>
            <button onClick={save} disabled={saving || !dirty} className="btn btn-primary w-full">
              {saving ? t('studio.saving') : dirty ? t('studio.save') : t('studio.saved')}
            </button>
            {error && <p className="mt-2" style={{ fontSize: 12, color: 'var(--rose)' }}>{error}</p>}
          </div>
        </aside>
      </div>
    </div>
  )
}

const varTokStyle: React.CSSProperties = {
  fontSize: 11, fontWeight: 700, color: 'var(--primary-ink)', background: 'var(--primary-soft)',
  border: '1px solid var(--primary-border)', borderRadius: 6, padding: '2px 8px', outline: 'none', maxWidth: 180,
}

function EmptyState({ demoId }: { demoId: string }) {
  const { t } = useTranslation()
  return (
    <div className="text-center max-w-sm" style={{ color: 'var(--text-muted)' }}>
      <div className="mx-auto mb-4 grid place-items-center" style={{ width: 56, height: 56, borderRadius: 16, background: 'var(--primary-soft)', color: 'var(--primary-ink)' }}>
        <ScreenGlyph size={26} />
      </div>
      <h2 style={{ fontSize: 18, fontWeight: 800, color: 'var(--text)', margin: '0 0 6px' }}>{t('studio.rpEmptyTitle')}</h2>
      <p style={{ fontSize: 13.5, lineHeight: 1.5, margin: '0 0 18px' }}>{t('studio.rpEmptyBody')}</p>
      <div className="flex items-center justify-center gap-2.5">
        <a href={EXTENSION_STORE_URL} target="_blank" rel="noopener noreferrer" className="btn btn-ghost">{t('studio.ndInstallExtension')}</a>
        <a href={`/extension-auth/?id=${demoId}`} className="btn btn-primary">{t('studio.rpConnectExtension')}</a>
      </div>
    </div>
  )
}

// ── shared presentational helpers ────────────────────────────────────────────
function Sep() { return <span style={{ width: 1, height: 24, background: 'var(--border)' }} /> }
function Chevron() { return <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="m15 18-6-6 6-6" /></svg> }
function ScreenGlyph({ size = 16 }: { size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="4" width="18" height="14" rx="2" /><path d="M3 9h18M8 4v5" /></svg>
}
function SecLabel({ children }: { children: ReactNode }) {
  return <span style={{ fontSize: 11, fontWeight: 800, letterSpacing: '0.06em', textTransform: 'uppercase', color: 'var(--text-dim)' }}>{children}</span>
}
function FieldLabel({ children }: { children: ReactNode }) {
  return <div style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--text-dim)', marginBottom: 5 }}>{children}</div>
}
function TypeBadge({ label }: { label: string }) {
  return <span className="inline-flex items-center gap-1.5" style={{ fontSize: 11, fontWeight: 800, letterSpacing: '0.03em', textTransform: 'uppercase', padding: '3px 9px', borderRadius: 7, color: 'var(--primary-ink)', background: 'var(--primary-soft)' }}>{label}</span>
}
function SavedDot({ saving, dirty }: { saving: boolean; dirty: boolean }) {
  const { t } = useTranslation()
  return (
    <span className="inline-flex items-center gap-1.5" style={{ fontSize: 12, color: 'var(--text-dim)', fontWeight: 600 }}>
      <span style={{ width: 7, height: 7, borderRadius: 999, background: dirty ? 'var(--text-dim)' : 'var(--green)' }} />
      {saving ? t('studio.saving') : dirty ? t('studio.draft') : t('studio.saved')}
    </span>
  )
}
function Seg({ value, onChange, options }: { value: string; onChange: (v: string) => void; options: { value: string; label: string }[] }) {
  return (
    <div className="flex gap-1 p-1" style={{ borderRadius: 11, background: 'var(--surface)', border: '1px solid var(--border)' }}>
      {options.map((o) => {
        const on = o.value === value
        return (
          <button key={o.value} onClick={() => onChange(o.value)} className="flex-1 text-center" style={{ padding: '7px 0', borderRadius: 8, fontSize: 12, fontWeight: on ? 700 : 600, background: on ? 'var(--panel)' : 'transparent', color: on ? 'var(--text)' : 'var(--text-muted)', boxShadow: on ? 'var(--sh-sm)' : 'none' }}>{o.label}</button>
        )
      })}
    </div>
  )
}
function Toggle({ on, onClick, label }: { on: boolean; onClick: () => void; label: string }) {
  return (
    <button onClick={onClick} className="flex items-center gap-2.5">
      <span style={{ width: 34, height: 20, borderRadius: 99, background: on ? 'var(--primary)' : 'var(--surface-hover)', border: '1px solid var(--border)', position: 'relative', flexShrink: 0 }}>
        <span style={{ position: 'absolute', top: 2, left: on ? 16 : 2, width: 16, height: 16, borderRadius: 99, background: '#fff', boxShadow: '0 1px 3px rgba(0,0,0,0.2)', transition: '0.15s' }} />
      </span>
      <span style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--text)' }}>{label}</span>
    </button>
  )
}
