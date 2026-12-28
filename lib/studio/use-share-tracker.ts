'use client'

import { useCallback, useEffect, useRef } from 'react'
import { supabase } from '@/lib/supabase'
import { logReplayBatch, logShareEvent } from './share-service'
import {
  hasNotifiedFirstOpen,
  markFirstOpenNotified,
  readReplayConsent,
  shareSessionKey,
} from './replay-consent'
import type { ResolvedShare, ReplaySample, ShareEventMeta } from './share-types'

const HEARTBEAT_MS = 10_000

// Session-replay capture (phase 2): passive, throttled sampling of cursor,
// scroll and clicks, only after the viewer allows it (ReplayConsentBar). No
// screen/keystroke capture. Flushed
// as coalesced batches so the owner can reconstruct the visit as a scrubbable
// playback without recording any pixels.
const REPLAY_FLUSH_MS = 8_000
const MOVE_THROTTLE_MS = 130
const SCROLL_THROTTLE_MS = 200
/** Hard cap so a viewer that stays offline can't grow the buffer unbounded. */
const REPLAY_MAX_BUFFER = 800

const clamp1000 = (v: number) => Math.max(0, Math.min(1000, Math.round(v)))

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
  /** This visit's session id (null before tracking starts). Kept in memory; it is
   *  stored in the browser only when the viewer allowed replay. */
  getSessionId: () => string | null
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
  /** The viewer said yes to replay and to being recognised on return. */
  replayAllowed: boolean,
): ShareTracker {
  const sessionRef = useRef<string | null>(null)
  const startedRef = useRef(false)
  const completedRef = useRef(false)
  const currentStep = useRef(0)
  const currentItem = useRef<TrackableItem | null>(null)
  const firedMilestones = useRef<Set<string>>(new Set())
  const lastBeat = useRef(Date.now())
  const replayAllowedRef = useRef(replayAllowed)
  replayAllowedRef.current = replayAllowed

  // Replay-capture buffers.
  const replayBuf = useRef<ReplaySample[]>([])
  const replayBase = useRef<number | null>(null)
  const replaySeq = useRef(0)

  const shareId = resolved?.share.id
  const recipientId = resolved?.recipient?.id ?? null

  useEffect(() => {
    if (!supabase || !shareId || !active || startedRef.current) return
    startedRef.current = true

    let sid: string | null = null
    // Drop a leftover visitor ID only when consent is not yes. Embed and kiosk
    // views skip replay without withdrawing a prior allow, so they must not
    // erase the stored ID.
    const consent = readReplayConsent(shareId)
    if (replayAllowedRef.current && consent === 'yes') {
      try {
        sid = localStorage.getItem(shareSessionKey(shareId))
      } catch {}
    }
    const isReturn = !!sid
    if (!sid) sid = crypto.randomUUID()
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
    // Viewers who have not allowed replay get a new session id every visit, and
    // notify-first-open dedupes public viewers only by sessionId. A local flag
    // (not a visitor ID, never sent to the server) keeps return visits from
    // retriggering the alert.
    if (!isReturn && urlToken && !hasNotifiedFirstOpen(shareId)) {
      markFirstOpenNotified(shareId)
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

  // Remember this browser only once the viewer has allowed it.
  useEffect(() => {
    if (!shareId || !active || !replayAllowed || !sessionRef.current) return
    try {
      localStorage.setItem(shareSessionKey(shareId), sessionRef.current)
    } catch {}
  }, [shareId, active, replayAllowed])

  // Passive replay capture. Attaches once the gate is passed AND the viewer has
  // allowed replay; stops as soon as they withdraw. Every listener is passive and
  // timestamp-throttled, so it never blocks scrolling or input. Only cursor/scroll/click positions are sampled —
  // never keystroke content, the screen, or other tabs.
  useEffect(() => {
    if (!supabase || !shareId || !active || !replayAllowed) return

    let lastMove = 0
    let lastScroll = 0

    const push = (k: ReplaySample['k'], x: number, y: number) => {
      const now = Date.now()
      if (replayBase.current == null) replayBase.current = now
      const buf = replayBuf.current
      buf.push({ t: now - replayBase.current, k, x: clamp1000(x), y: clamp1000(y) })
      if (buf.length > REPLAY_MAX_BUFFER) buf.shift()
    }

    const flush = () => {
      if (!supabase || !sessionRef.current) return
      const buf = replayBuf.current
      if (buf.length === 0) return
      const samples = buf.splice(0, buf.length)
      const base = replayBase.current ?? Date.now()
      replayBase.current = null
      logReplayBatch(supabase, {
        share_id: shareId,
        recipient_id: recipientId,
        session_id: sessionRef.current,
        seq: replaySeq.current++,
        base_ms: base,
        viewport_w: window.innerWidth,
        viewport_h: window.innerHeight,
        samples,
      })
    }

    const onMove = (e: PointerEvent) => {
      const now = Date.now()
      if (now - lastMove < MOVE_THROTTLE_MS) return
      lastMove = now
      const w = window.innerWidth || 1
      const h = window.innerHeight || 1
      push('m', (e.clientX / w) * 1000, (e.clientY / h) * 1000)
    }

    const onScroll = (e: Event) => {
      const now = Date.now()
      if (now - lastScroll < SCROLL_THROTTLE_MS) return
      lastScroll = now
      const t = e.target
      let top = 0
      let range = 0
      if (t instanceof Element) {
        top = t.scrollTop
        range = t.scrollHeight - t.clientHeight
      } else {
        const el = document.scrollingElement || document.documentElement
        top = el.scrollTop
        range = el.scrollHeight - el.clientHeight
      }
      const frac = range > 0 ? top / range : 0
      push('s', 0, frac * 1000)
    }

    const onDown = (e: PointerEvent) => {
      const w = window.innerWidth || 1
      const h = window.innerHeight || 1
      push('c', (e.clientX / w) * 1000, (e.clientY / h) * 1000)
    }

    const onHidden = () => {
      if (document.visibilityState === 'hidden') flush()
    }

    window.addEventListener('pointermove', onMove, { passive: true })
    document.addEventListener('scroll', onScroll, { passive: true, capture: true })
    window.addEventListener('pointerdown', onDown, { passive: true })
    document.addEventListener('visibilitychange', onHidden)
    window.addEventListener('pagehide', flush)
    const iv = setInterval(flush, REPLAY_FLUSH_MS)

    return () => {
      flush()
      clearInterval(iv)
      window.removeEventListener('pointermove', onMove)
      document.removeEventListener('scroll', onScroll, { capture: true } as EventListenerOptions)
      window.removeEventListener('pointerdown', onDown)
      document.removeEventListener('visibilitychange', onHidden)
      window.removeEventListener('pagehide', flush)
    }
  }, [shareId, recipientId, active, replayAllowed])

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

  const getSessionId = useCallback(() => sessionRef.current, [])

  return { trackStep, trackComplete, trackItemOpen, trackItemProgress, trackDownload, trackCta, setCurrentItem, getSessionId }
}
