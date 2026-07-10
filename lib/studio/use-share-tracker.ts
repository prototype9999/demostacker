'use client'

import { useCallback, useEffect, useRef } from 'react'
import { supabase } from '@/lib/supabase'
import { logShareEvent } from './share-service'
import type { ResolvedShare, ShareEventMeta } from './share-types'

const HEARTBEAT_MS = 10_000

/** The minimal item shape the tracker needs (HubItem / Video both satisfy it). */
export interface TrackableItem {
  id: string
  title?: string | null
}

/** Callbacks returned by useShareTracker for the share players to wire up. */
export interface ShareTracker {
  trackStep: (index: number) => void
  trackComplete: () => void
  /** Viewer clicked into a hub item — logs `item_open` and makes the heartbeat
   *  attribute subsequent watch time to it. */
  trackItemOpen: (item: TrackableItem, extra?: ShareEventMeta) => void
  /** Video progress as a 0..1 fraction; logs quartile `item_progress` milestones. */
  trackItemProgress: (item: TrackableItem, fraction: number) => void
  /** Viewer opened a downloadable item (pdf/slides). */
  trackDownload: (item: TrackableItem, kind?: string) => void
  /** Viewer clicked a CTA/link on the hub page. */
  trackCta: (slot: string, href?: string) => void
  /** Point watch-time attribution at an item (or back at the page with null). */
  setCurrentItem: (item: TrackableItem | null) => void
}

/** Coarse, dependency-free user-agent label ("Mac · Chrome"). Stored as data. */
function parseDevice(ua: string): string {
  const os = /iPhone|iPad/.test(ua)
    ? 'iOS'
    : /Android/.test(ua)
      ? 'Android'
      : /Mac/.test(ua)
        ? 'Mac'
        : /Windows/.test(ua)
          ? 'Windows'
          : /Linux/.test(ua)
            ? 'Linux'
            : 'Other'
  const browser = /Edg\//.test(ua)
    ? 'Edge'
    : /OPR\//.test(ua)
      ? 'Opera'
      : /Chrome\//.test(ua)
        ? 'Chrome'
        : /Firefox\//.test(ua)
          ? 'Firefox'
          : /Safari\//.test(ua)
            ? 'Safari'
            : 'Browser'
  return `${os} · ${browser}`
}

/** One-time client context attached to the open/return event. The timezone is
 *  the coarse, privacy-friendly location signal — no IP geolocation. */
function clientMeta(): ShareEventMeta {
  const meta: ShareEventMeta = {}
  try {
    meta.device = parseDevice(navigator.userAgent)
    meta.referrer = document.referrer || ''
    meta.tz = Intl.DateTimeFormat().resolvedOptions().timeZone
    meta.lang = navigator.language
  } catch {}
  return meta
}

const MILESTONES = [25, 50, 75, 100]

/**
 * Tracks a recipient's session on the public share page. Once the email gate is
 * passed (`active`), it emits `open` (or `return` when this browser has seen the
 * share before), periodic watch-time heartbeats attributed to the currently open
 * item, and the item/action events via the returned callbacks. A genuine first
 * `open` also pings the notify-first-open edge function so the owner gets an
 * instant alert. All writes are best-effort and never block playback.
 */
export function useShareTracker(
  resolved: ResolvedShare | null,
  /** Raw token from the /s?token= URL — proves the share to the edge function. */
  urlToken: string | null,
  email: string | null,
  viewerName: string | null,
  active: boolean,
): ShareTracker {
  const sessionRef = useRef<string | null>(null)
  const startedRef = useRef(false)
  const completedRef = useRef(false)
  const currentStep = useRef(0)
  const currentItem = useRef<TrackableItem | null>(null)
  const firedMilestones = useRef<Set<string>>(new Set())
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
      meta: clientMeta(),
    })

    // First open in this browser — let the owner know (server dedupes per
    // viewer and honors the per-share alert switch). Best-effort only.
    if (!isReturn && urlToken) {
      supabase.functions
        .invoke('notify-first-open', {
          body: { token: urlToken, sessionId: sid, email, viewerName },
        })
        .catch(() => {})
    }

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
        item_id: currentItem.current?.id ?? null,
        item_title: currentItem.current?.title ?? null,
      })
    }, HEARTBEAT_MS)

    return () => clearInterval(iv)
  }, [shareId, recipientId, email, viewerName, active, urlToken])

  const emit = useCallback(
    (event: Omit<Parameters<typeof logShareEvent>[1], 'share_id' | 'recipient_id' | 'session_id'>) => {
      if (!supabase || !sessionRef.current || !shareId) return
      logShareEvent(supabase, {
        share_id: shareId,
        recipient_id: recipientId,
        session_id: sessionRef.current,
        email,
        ...event,
      })
    },
    [shareId, recipientId, email],
  )

  const trackStep = useCallback(
    (index: number) => {
      currentStep.current = index
      emit({ event_type: 'step_view', step_index: index, duration_ms: 0 })
    },
    [emit],
  )

  const trackComplete = useCallback(() => {
    if (completedRef.current) return
    completedRef.current = true
    emit({ event_type: 'complete' })
  }, [emit])

  const setCurrentItem = useCallback((item: TrackableItem | null) => {
    currentItem.current = item
  }, [])

  const trackItemOpen = useCallback(
    (item: TrackableItem, extra?: ShareEventMeta) => {
      currentItem.current = item
      currentStep.current += 1
      emit({
        event_type: 'item_open',
        step_index: currentStep.current,
        item_id: item.id,
        item_title: item.title ?? null,
        meta: extra,
      })
    },
    [emit],
  )

  const trackItemProgress = useCallback(
    (item: TrackableItem, fraction: number) => {
      const pct = Math.round(fraction * 100)
      for (const m of MILESTONES) {
        if (pct < m) break
        const key = `${item.id}:${m}`
        if (firedMilestones.current.has(key)) continue
        firedMilestones.current.add(key)
        emit({
          event_type: 'item_progress',
          item_id: item.id,
          item_title: item.title ?? null,
          meta: { pct: m },
        })
      }
    },
    [emit],
  )

  const trackDownload = useCallback(
    (item: TrackableItem, kind?: string) => {
      emit({
        event_type: 'download',
        item_id: item.id,
        item_title: item.title ?? null,
        meta: kind ? { kind } : undefined,
      })
    },
    [emit],
  )

  const trackCta = useCallback(
    (slot: string, href?: string) => {
      emit({ event_type: 'cta_click', meta: { slot, href } })
    },
    [emit],
  )

  return { trackStep, trackComplete, trackItemOpen, trackItemProgress, trackDownload, trackCta, setCurrentItem }
}
