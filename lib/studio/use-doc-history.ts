'use client'

import { useCallback, useEffect, useRef, useState } from 'react'

export interface DocHistory {
  undo: () => void
  redo: () => void
  canUndo: boolean
  canRedo: boolean
  /** Suppress recording of the NEXT doc change (saves, persisted appends, async patches). */
  skipNext: () => void
}

/**
 * Whole-document undo/redo over an immutable snapshot (`doc` must get a new
 * reference on every edit — e.g. `useMemo(() => ({ demo, steps }), [demo, steps])`).
 *
 * Recording is driven by an effect on `doc`, with a time-window coalescer:
 * changes landing within `coalesceMs` of the previous one collapse into a single
 * history entry, so typing bursts and pointer-drag floods (a timeline trim
 * updates the doc on every pointermove) cost one Cmd+Z, not hundreds. The
 * trade-off is that two *discrete* actions fired within the window also merge —
 * acceptable; a coalesce-key API (see HubEditor's commitDraft) is the upgrade
 * path if that ever bites.
 *
 * The hook installs Cmd/Ctrl+Z (undo) and Cmd/Ctrl+Shift+Z (redo) itself,
 * skipping events from inputs/textareas/contentEditable so native text undo
 * keeps working.
 */
export function useDocHistory<T>(
  doc: T | null,
  applyDoc: (doc: T) => void,
  opts?: { cap?: number; coalesceMs?: number },
): DocHistory {
  const cap = opts?.cap ?? 50
  const coalesceMs = opts?.coalesceMs ?? 400

  const prevRef = useRef<T | null>(null)
  const pastRef = useRef<T[]>([])
  const futureRef = useRef<T[]>([])
  const lastEditAtRef = useRef(0)
  const skipRef = useRef(false)
  // Bumped whenever the stacks change so canUndo/canRedo re-render.
  const [, setTick] = useState(0)

  const applyRef = useRef(applyDoc)
  useEffect(() => { applyRef.current = applyDoc })

  useEffect(() => {
    if (doc === null) return
    if (skipRef.current) {
      // Programmatic change (save reflow, undo/redo apply, persisted capture).
      skipRef.current = false
      prevRef.current = doc
      return
    }
    if (prevRef.current === null || prevRef.current === doc) {
      // Initial hydration (or no real change) — just seed the baseline.
      prevRef.current = doc
      return
    }
    const now = Date.now()
    if (now - lastEditAtRef.current > coalesceMs) {
      pastRef.current.push(prevRef.current)
      if (pastRef.current.length > cap) pastRef.current.shift()
    }
    // Any fresh edit — coalesced or not — invalidates the redo branch.
    futureRef.current = []
    lastEditAtRef.current = now
    prevRef.current = doc
    setTick((n) => n + 1)
  }, [doc, cap, coalesceMs])

  const undo = useCallback(() => {
    const cur = prevRef.current
    const prev = pastRef.current.pop()
    if (!prev || cur === null) return
    futureRef.current.unshift(cur)
    // Update the baseline synchronously so rapid repeated undos don't race the effect.
    prevRef.current = prev
    skipRef.current = true
    lastEditAtRef.current = 0
    applyRef.current(prev)
    setTick((n) => n + 1)
  }, [])

  const redo = useCallback(() => {
    const cur = prevRef.current
    const next = futureRef.current.shift()
    if (!next || cur === null) return
    pastRef.current.push(cur)
    if (pastRef.current.length > cap) pastRef.current.shift()
    prevRef.current = next
    skipRef.current = true
    lastEditAtRef.current = 0
    applyRef.current(next)
    setTick((n) => n + 1)
  }, [cap])

  const skipNext = useCallback(() => { skipRef.current = true }, [])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey) || e.key.toLowerCase() !== 'z') return
      const el = e.target as HTMLElement | null
      const tag = el?.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA' || el?.isContentEditable) return // keep native text undo
      e.preventDefault()
      if (e.shiftKey) redo()
      else undo()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [undo, redo])

  return {
    undo,
    redo,
    canUndo: pastRef.current.length > 0,
    canRedo: futureRef.current.length > 0,
    skipNext,
  }
}
