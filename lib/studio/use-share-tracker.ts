'use client'

import { useCallback, useEffect, useRef } from 'react'
import { supabase } from '@/lib/supabase'
import { logShareEvent } from './share-service'
import type { ResolvedShare } from './share-types'

const HEARTBEAT_MS = 10_000

/**
 * Tracks a recipient's session on the public share page. Once the email gate is
 * passed (`active`), it emits `open` (or `return` when this browser has seen the
 * share before), periodic watch-time heartbeats, and `step_view` / `complete`
 * via the returned callbacks. All writes are best-effort and never block playback.
 */
export function useShareTracker(
  resolved: ResolvedShare | null,
  email: string | null,
  viewerName: string | null,
  active: boolean,
) {
  const sessionRef = useRef<string | null>(null)
  const startedRef = useRef(false)
  const completedRef = useRef(false)
  const currentStep = useRef(0)
  const lastBeat = useRef(Date.now())

  const shareId = resolved?.share.id
  const recipientId = resolved?.recipient?.id ?? null

  useEffect(() => {
    if (!supabase || !shareId || !active || startedRef.current) return
    startedRef.current = true

    const key = `demostacker_share_session_${shareId}`
    let sid: string | null = null
    try {
      sid = localStorage.getItem(key)
    } catch {}
    const isReturn = !!sid
    if (!sid) {
      sid = crypto.randomUUID()
      try {
        localStorage.setItem(key, sid)
      } catch {}
    }
    sessionRef.current = sid

    logShareEvent(supabase, {
      share_id: shareId,
      recipient_id: recipientId,
      session_id: sid,
      email,
      viewer_name: viewerName,
      event_type: isReturn ? 'return' : 'open',
    })

    lastBeat.current = Date.now()
    const iv = setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) {
        lastBeat.current = Date.now()
        return
      }
      const delta = Date.now() - lastBeat.current
      lastBeat.current = Date.now()
      if (!supabase || !sessionRef.current) return
      logShareEvent(supabase, {
        share_id: shareId,
        recipient_id: recipientId,
        session_id: sessionRef.current,
        email,
        event_type: 'step_view',
        step_index: currentStep.current,
        duration_ms: delta,
      })
    }, HEARTBEAT_MS)

    return () => clearInterval(iv)
  }, [shareId, recipientId, email, viewerName, active])

  const trackStep = useCallback(
    (index: number) => {
      currentStep.current = index
      if (!supabase || !sessionRef.current || !shareId) return
      logShareEvent(supabase, {
        share_id: shareId,
        recipient_id: recipientId,
        session_id: sessionRef.current,
        email,
        event_type: 'step_view',
        step_index: index,
        duration_ms: 0,
      })
    },
    [shareId, recipientId, email],
  )

  const trackComplete = useCallback(() => {
    if (completedRef.current) return
    if (!supabase || !sessionRef.current || !shareId) return
    completedRef.current = true
    logShareEvent(supabase, {
      share_id: shareId,
      recipient_id: recipientId,
      session_id: sessionRef.current,
      email,
      event_type: 'complete',
    })
  }, [shareId, recipientId, email])

  return { trackStep, trackComplete }
}
