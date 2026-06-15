'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { useTranslation } from 'react-i18next'
import type { User } from '@supabase/supabase-js'
import { supabase } from '@/lib/supabase'
import {
  type SearchKind,
  type SearchResult,
  aggregateSearchIndex,
  filterResults,
} from '@/lib/studio/search-service'

const GROUP_ORDER: SearchKind[] = ['demo', 'stack', 'brand', 'shared']
const GROUP_KEY: Record<SearchKind, string> = {
  demo: 'search.groupDemos',
  stack: 'search.groupStacks',
  brand: 'search.groupTemplates',
  shared: 'search.groupShared',
}

/** Expanding global content search in the top bar. Cmd/Ctrl+K opens, Esc closes. */
export default function SearchPalette() {
  const { t } = useTranslation()
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [index, setIndex] = useState<SearchResult[] | null>(null)
  const [active, setActive] = useState(0)
  const [user, setUser] = useState<User | null>(null)
  const rootRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!supabase) return
    supabase.auth.getUser().then(({ data }) => setUser(data.user ?? null))
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => setUser(s?.user ?? null))
    return () => sub.subscription.unsubscribe()
  }, [])

  const load = useCallback(() => {
    if (!supabase || !user) return
    aggregateSearchIndex(supabase, user).then(setIndex)
  }, [user])

  const openPalette = useCallback(() => {
    setOpen(true)
    setQuery('')
    setActive(0)
    load()
    requestAnimationFrame(() => inputRef.current?.focus())
  }, [load])

  const close = useCallback(() => setOpen(false), [])

  // Cmd/Ctrl+K toggles the palette from anywhere.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        open ? close() : openPalette()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, openPalette, close])

  // Outside click closes.
  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) close()
    }
    document.addEventListener('mousedown', onDown)
    return () => document.removeEventListener('mousedown', onDown)
  }, [open, close])

  const filtered = useMemo(() => filterResults(index ?? [], query), [index, query])

  // Group in display order; `flat` is the same order used for keyboard highlight
  // AND Enter, so the two never disagree.
  const grouped = useMemo(
    () => GROUP_ORDER
      .map((kind) => ({ kind, items: filtered.filter((r) => r.kind === kind) }))
      .filter((g) => g.items.length > 0),
    [filtered],
  )
  const flat = useMemo(() => grouped.flatMap((g) => g.items), [grouped])

  const go = useCallback((r: SearchResult) => {
    close()
    router.push(r.href)
  }, [router, close])

  const onInputKey = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') { close(); return }
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive((i) => Math.min(i + 1, flat.length - 1)) }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((i) => Math.max(i - 1, 0)) }
    else if (e.key === 'Enter') { const r = flat[active]; if (r) go(r) }
  }

  useEffect(() => { setActive(0) }, [query])

  return (
    <div ref={rootRef} style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
      {open ? (
        <div style={{ position: 'relative' }}>
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={onInputKey}
            placeholder={t('search.placeholder')}
            style={{
              width: 240, height: 30, padding: '0 12px', borderRadius: 999, fontSize: 13,
              background: 'rgba(255,255,255,0.12)', color: '#fff', border: '1px solid rgba(255,255,255,0.18)',
              outline: 'none',
            }}
          />
          <div
            className="cs-app"
            style={{
              position: 'absolute', top: 'calc(100% + 10px)', right: 0, width: 360, maxWidth: 'calc(100vw - 24px)',
              background: 'var(--panel)', color: 'var(--text)', border: '1px solid var(--panel-border)',
              borderRadius: 'var(--r-lg)', boxShadow: 'var(--sh-lg)', zIndex: 200, overflow: 'hidden',
              animation: 'cs-pop-tl 0.16s var(--ease)',
            }}
          >
            <div style={{ maxHeight: 420, overflowY: 'auto', padding: 6 }}>
              {index === null ? (
                <p style={{ fontSize: 13, color: 'var(--text-muted)', textAlign: 'center', padding: '20px 0', margin: 0 }}>{t('search.loading')}</p>
              ) : flat.length === 0 ? (
                <p style={{ fontSize: 13, color: 'var(--text-muted)', textAlign: 'center', padding: '20px 0', margin: 0 }}>{t('search.noResults')}</p>
              ) : (
                grouped.map((g) => (
                  <div key={g.kind} style={{ marginBottom: 4 }}>
                    <div style={{ fontSize: 10.5, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--text-dim)', padding: '8px 10px 4px' }}>
                      {t(GROUP_KEY[g.kind])}
                    </div>
                    {g.items.map((r) => {
                      const isActive = flat[active]?.id === r.id && flat[active]?.kind === r.kind
                      return (
                        <button
                          key={`${r.kind}-${r.id}`}
                          onClick={() => go(r)}
                          onMouseEnter={() => setActive(flat.findIndex((x) => x.id === r.id && x.kind === r.kind))}
                          style={{
                            display: 'flex', alignItems: 'center', gap: 8, width: '100%', textAlign: 'left',
                            padding: '8px 10px', border: 'none', borderRadius: 'var(--r-sm)', cursor: 'pointer',
                            background: isActive ? 'var(--surface-hover)' : 'transparent', color: 'var(--text)',
                            fontSize: 13.5, fontWeight: 600,
                          }}
                        >
                          <span style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{r.title}</span>
                        </button>
                      )
                    })}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      ) : (
        <button
          onClick={openPalette}
          title={t('search.open')}
          aria-label={t('search.open')}
          className="text-white/50 hover:text-white/90 transition-colors p-1 rounded"
          style={{ lineHeight: 1 }}
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="11" cy="11" r="7" />
            <path d="m21 21-4.3-4.3" />
          </svg>
        </button>
      )}
    </div>
  )
}
