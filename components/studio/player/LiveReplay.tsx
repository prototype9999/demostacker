'use client'

import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { supabase } from '@/lib/supabase'
import { getLiveCapture, loadLiveAssets } from '@/lib/studio/live-service'
import { buildReplayDoc } from '@/lib/studio/live-replay'

/**
 * Public player for a Live Capture demo. Loads the entry HTML + recorded network
 * log (anonymously, via public-read RLS), builds a replayable document, and runs
 * the captured app's own JS against the recording in an iframe.
 *
 * NOTE (security, follow-up): the replay needs `allow-same-origin` for the app's
 * storage/IndexedDB to work. With srcDoc that shares the parent origin, so before
 * GA this should be served from a dedicated isolated origin/route rather than
 * inline srcDoc. Acceptable for the beta since the content is the customer's own
 * capture, gated behind publish.
 */
export default function LiveReplay({ demoId, debug = false }: { demoId: string; debug?: boolean }) {
  const { t } = useTranslation()
  const [doc, setDoc] = useState<string | null>(null)
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading')
  // Diagnostics: requests the running app made that weren't in the recording.
  const [misses, setMisses] = useState<string[]>([])
  const [showDiag, setShowDiag] = useState(false)

  useEffect(() => {
    const onMsg = (e: MessageEvent) => {
      let key: string | null = null
      if (e.data?.type === 'ds-live-miss') key = `MISS ${e.data.method || 'GET'} ${e.data.url}`
      else if (e.data?.type === 'ds-live-error') key = `ERROR ${e.data.message}`
      if (!key) return
      const k = key
      setMisses((prev) => (prev.includes(k) || prev.length > 300 ? prev : [...prev, k]))
    }
    window.addEventListener('message', onMsg)
    return () => window.removeEventListener('message', onMsg)
  }, [])

  useEffect(() => {
    if (!supabase) {
      setState('error')
      return
    }
    let cancelled = false
    getLiveCapture(supabase, demoId)
      .then(async (cap) => {
        if (!cap || !cap.entry_url) {
          if (!cancelled) setState('error')
          return
        }
        const { entryHtml, log } = await loadLiveAssets(cap)
        if (cancelled) return
        if (!entryHtml) {
          setState('error')
          return
        }
        try {
          setDoc(buildReplayDoc(entryHtml, log, cap.base_url || ''))
          setState('ready')
        } catch {
          setState('error')
        }
      })
      .catch(() => {
        if (!cancelled) setState('error')
      })
    return () => {
      cancelled = true
    }
  }, [demoId])

  if (state === 'loading') return <Centered>{t('share.liveLoading')}</Centered>
  if (state === 'error' || !doc) return <Centered>{t('share.liveUnavailable')}</Centered>

  return (
    <div className="flex flex-col h-full" style={{ background: 'var(--bg)' }}>
      <div
        className="shrink-0 flex items-center gap-2 px-3"
        style={{ height: 32, background: 'var(--panel)', borderBottom: '1px solid var(--border)', fontSize: 11, color: 'var(--text-muted)' }}
      >
        <span style={{ fontWeight: 700, color: 'var(--primary-ink)', background: 'var(--primary-soft)', padding: '2px 8px', borderRadius: 999 }}>
          {t('share.liveBeta')}
        </span>
        <span className="truncate">{t('share.liveHint')}</span>
        {debug && (
          <button
            onClick={() => setShowDiag((v) => !v)}
            className="ml-auto shrink-0"
            style={{ fontSize: 11, fontWeight: 700, color: misses.length ? 'var(--rose)' : 'var(--text-muted)' }}
          >
            {t('share.liveMisses', { count: misses.length })}
          </button>
        )}
      </div>
      <iframe
        title="Live sandbox"
        srcDoc={doc}
        sandbox="allow-scripts allow-same-origin"
        style={{ flex: 1, width: '100%', border: 'none', background: '#fff' }}
      />
      {debug && showDiag && (
        <div style={{ maxHeight: 180, overflow: 'auto', borderTop: '1px solid var(--border)', background: 'var(--panel)', padding: '8px 12px', fontFamily: 'monospace', fontSize: 10.5, color: 'var(--text-muted)' }}>
          {misses.length === 0 ? (
            <span>{t('share.liveNoMisses')}</span>
          ) : (
            misses.map((m) => <div key={m} className="truncate">{m}</div>)
          )}
        </div>
      )}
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
