'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { supabase } from '@/lib/supabase'
import { listScreens, getLinkmap, loadScreenHtml } from '@/lib/studio/replica-service'
import { instrumentReplicaForViewer, type ScreenEdits } from '@/lib/studio/replica-instrument'
import type { ReplicaScreen, ReplicaVariable } from '@/lib/studio/types'

type LinkMap = Record<string, Record<string, string>>

/**
 * Public, free-roam sandbox player for a published Replica demo. Loads the
 * captured screens + link map (anonymously, via public-read RLS), renders the
 * active screen in a sandboxed iframe, and lets the viewer navigate via authored
 * links, a screen switcher, or Back. Reuses the viewer instrumentation in
 * lib/studio/replica-instrument.ts (published edits + clickable linkmap).
 */
export default function ReplicaSandbox({
  demoId,
  onScreenView,
}: {
  demoId: string
  onScreenView?: (index: number) => void
}) {
  const { t } = useTranslation()
  const [screens, setScreens] = useState<ReplicaScreen[]>([])
  const [linkmap, setLinkmap] = useState<LinkMap>({})
  const [variables, setVariables] = useState<ReplicaVariable[]>([])
  const [htmlByScreen, setHtmlByScreen] = useState<Record<string, string>>({})
  const [activeId, setActiveId] = useState<string | null>(null)
  const [history, setHistory] = useState<string[]>([])
  const [showLinks, setShowLinks] = useState(false)
  const [loading, setLoading] = useState(true)
  const iframeRef = useRef<HTMLIFrameElement | null>(null)

  // Load screens + link map once.
  useEffect(() => {
    if (!supabase) {
      setLoading(false)
      return
    }
    Promise.all([listScreens(supabase, demoId), getLinkmap(supabase, demoId)])
      .then(([scr, lm]) => {
        setScreens(scr)
        setLinkmap(lm.map ?? {})
        setVariables(lm.variables ?? [])
        if (scr.length) setActiveId(scr[0].id)
      })
      .finally(() => setLoading(false))
  }, [demoId])

  const activeScreen = screens.find((s) => s.id === activeId) ?? null
  const activeHtml = (activeScreen && htmlByScreen[activeScreen.id]) ?? ''
  const htmlLoading = !!activeScreen && htmlByScreen[activeScreen.id] === undefined
  const varMap = useMemo(() => Object.fromEntries(variables.map((v) => [v.id, v.value])), [variables])

  // Lazy-load the active screen's HTML (mirrors ReplicaEditor) and cache by id.
  useEffect(() => {
    if (!activeScreen || htmlByScreen[activeScreen.id] !== undefined) return
    let cancelled = false
    loadScreenHtml(activeScreen).then((html) => {
      if (!cancelled) setHtmlByScreen((prev) => ({ ...prev, [activeScreen.id]: html }))
    })
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeScreen?.id])

  const srcDoc = useMemo(() => {
    if (!activeScreen || !activeHtml) return ''
    return instrumentReplicaForViewer(activeHtml, {
      edits: (activeScreen.edits ?? {}) as ScreenEdits,
      variables: varMap,
      links: (activeId && linkmap[activeId]) || {},
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeScreen?.id, activeHtml, varMap, linkmap])

  // Report each screen view for analytics.
  useEffect(() => {
    if (!activeId) return
    const idx = screens.findIndex((s) => s.id === activeId)
    if (idx >= 0) onScreenView?.(idx)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeId])

  const goto = useCallback(
    (targetId: string, record = true) => {
      if (!screens.some((s) => s.id === targetId)) return
      setActiveId((cur) => {
        if (cur && record && cur !== targetId) setHistory((h) => [...h, cur])
        return targetId
      })
    },
    [screens],
  )

  const back = useCallback(() => {
    setHistory((h) => {
      if (!h.length) return h
      const prev = h[h.length - 1]
      setActiveId(prev)
      return h.slice(0, -1)
    })
  }, [])

  // Navigation requests from the instrumented iframe.
  useEffect(() => {
    const onMsg = (e: MessageEvent) => {
      if (e.data?.type === 'replica:navigate' && typeof e.data.target === 'string') goto(e.data.target)
    }
    window.addEventListener('message', onMsg)
    return () => window.removeEventListener('message', onMsg)
  }, [goto])

  // Push the highlight toggle into the iframe whenever it (or the screen) changes.
  useEffect(() => {
    iframeRef.current?.contentWindow?.postMessage({ type: 'replica:highlight', on: showLinks }, '*')
  }, [showLinks, activeId, activeHtml])

  if (loading) return <Centered>{t('share.loading')}</Centered>
  if (!activeScreen) return <Centered>{t('share.rpSandboxEmpty')}</Centered>

  return (
    <div className="flex flex-col h-full" style={{ background: 'var(--bg)' }}>
      <div
        className="flex items-center gap-2 px-3 shrink-0"
        style={{ height: 44, background: 'var(--panel)', borderBottom: '1px solid var(--border)' }}
      >
        <button
          onClick={back}
          disabled={!history.length}
          className="inline-flex items-center gap-1.5 text-sm font-semibold"
          style={{ padding: '6px 10px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--surface)', color: history.length ? 'var(--text)' : 'var(--text-dim)', cursor: history.length ? 'pointer' : 'default' }}
        >
          <Chevron /> {t('share.rpSandboxBack')}
        </button>

        <label className="flex items-center gap-1.5 ml-1" style={{ fontSize: 12, color: 'var(--text-muted)' }}>
          <span className="font-semibold">{t('share.rpSandboxScreen')}</span>
          <select
            value={activeId ?? ''}
            onChange={(e) => goto(e.target.value)}
            className="input"
            style={{ padding: '5px 8px', maxWidth: 240 }}
          >
            {screens.map((s, i) => (
              <option key={s.id} value={s.id}>
                {String(i + 1).padStart(2, '0')} · {s.label}
              </option>
            ))}
          </select>
        </label>

        <div className="flex-1" />

        <button
          onClick={() => setShowLinks((v) => !v)}
          className="inline-flex items-center gap-1.5 text-sm font-semibold"
          style={{ padding: '6px 10px', borderRadius: 8, border: '1px solid var(--border)', background: showLinks ? 'var(--primary-soft)' : 'var(--surface)', color: showLinks ? 'var(--primary-ink)' : 'var(--text-muted)' }}
        >
          {showLinks ? t('share.rpSandboxHideLinks') : t('share.rpSandboxShowLinks')}
        </button>
      </div>

      <div className="flex-1 min-h-0 relative">
        {htmlLoading && <Centered>{t('share.loading')}</Centered>}
        <iframe
          key={activeScreen.id}
          ref={iframeRef}
          title={activeScreen.label}
          srcDoc={srcDoc}
          sandbox="allow-scripts"
          onLoad={(e) => e.currentTarget.contentWindow?.postMessage({ type: 'replica:highlight', on: showLinks }, '*')}
          style={{ width: '100%', height: '100%', border: 'none', background: '#fff' }}
        />
      </div>
    </div>
  )
}

function Centered({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-center h-full text-sm" style={{ color: 'var(--text-muted)' }}>
      {children}
    </div>
  )
}

function Chevron() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
      <path d="m15 18-6-6 6-6" />
    </svg>
  )
}
