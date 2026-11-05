import type { SupabaseClient, User } from '@supabase/supabase-js'
import { type CoverItem, itemThumbUrl } from './item-thumb'
import { listShares } from './share-service'
import type {
  Share,
  ShareRecipient,
  ShareEvent,
  ShareReplayBatch,
  AnalyticsRange,
  FollowUpStatus,
  ShareAnalytics,
  ShareAnalyticsRow,
  ViewerSummary,
  ShareVisit,
  ItemAttention,
  FunnelStage,
  ShareDetail,
  ReplayPoint,
  ReplayScene,
  ReplayMarker,
  VisitReplay,
} from './share-types'

// Aggregation layer for the Analytics page. Like its predecessor in
// share-service.ts, everything is computed client-side over RLS-scoped rows:
// the event log stays server-side-protected and the math is fully type-checked.
// Phase-1 volumes are modest; server-side rollups are the phase-2 escape hatch.

const DAY = 24 * 60 * 60 * 1000
/** A gap of more than 30 minutes between events starts a new visit. */
const VISIT_GAP_MS = 30 * 60 * 1000
/** Watch time saturating the engagement score's time component (5 minutes). */
const SCORE_WATCH_CAP_MS = 5 * 60 * 1000

/** A viewer is keyed by recipient (invite) or anonymous session (public). */
function viewerKey(e: ShareEvent): string {
  return e.recipient_id || e.session_id
}

function ts(e: ShareEvent): number {
  return e.created_at ? Date.parse(e.created_at) : 0
}

function rangeStart(range: AnalyticsRange, now: number): number {
  if (range === '7d') return now - 7 * DAY
  if (range === '30d') return now - 30 * DAY
  return 0
}

function deriveStatus(row: {
  opened: boolean
  invited: number
  opens: number
  completionPct: number
  totalWatchMs: number
  lastActivity: number | null
  createdAt: number
  now: number
}): FollowUpStatus {
  const { opened, invited, opens, completionPct, totalWatchMs, lastActivity, createdAt, now } = row
  const recent = (ms: number) => lastActivity != null && now - lastActivity <= ms
  if (opened && (completionPct >= 60 || totalWatchMs > 90_000) && recent(2 * DAY)) return 'hot'
  if (opened && recent(7 * DAY)) return 'engaged'
  if (invited > 0 && opens === 0 && now - createdAt > 3 * DAY) return 'stalled'
  if (opened && !recent(7 * DAY)) return 'stalled'
  return 'none'
}

/** A first-open alert row (notifications of type share_first_open). */
interface FirstOpenAlert {
  createdAt: number
  shareId: string
  viewerKey: string
}

const ACTION_TYPES = new Set(['download', 'cta_click', 'lead_capture', 'question_submit'])

// ─── Item catalog (share snapshot → item metadata) ───────────────────────────

interface ItemInfo {
  title: string
  topic: string | null
  topicId: string | null
  kind: string | null
  thumbnailUrl: string | null
  order: number
}

/** Map item id → display metadata from the share's frozen snapshot. */
function itemCatalog(share: Share): Map<string, ItemInfo> {
  const map = new Map<string, ItemInfo>()
  const topics = share.hub_snapshot?.content?.topics ?? share.stack_snapshot?.topics ?? []
  let order = 0
  for (const tp of topics) {
    for (const v of tp.videos ?? []) {
      map.set(v.id, {
        title: v.title,
        topic: tp.name,
        topicId: tp.id,
        kind: v.content_type ?? null,
        thumbnailUrl: itemThumbUrl(v as CoverItem),
        order: order++,
      })
    }
  }
  // Q&A surfaces ('qa' template) open like any item: answer attachments and
  // the section resource row need catalog rows so attention/coverage see them.
  for (const tp of share.hub_snapshot?.content?.topics ?? []) {
    for (const entry of tp.qa ?? []) {
      const v = entry.item
      if (!v || map.has(v.id)) continue
      map.set(v.id, {
        title: v.title,
        topic: tp.name,
        topicId: tp.id,
        kind: v.content_type ?? null,
        thumbnailUrl: itemThumbUrl(v as CoverItem),
        order: order++,
      })
    }
  }
  for (const v of share.hub_snapshot?.content?.qaAssets ?? []) {
    if (map.has(v.id)) continue
    map.set(v.id, {
      title: v.title,
      topic: null,
      topicId: null,
      kind: v.content_type ?? null,
      thumbnailUrl: itemThumbUrl(v as CoverItem),
      order: order++,
    })
  }
  return map
}

// ─── Visits ───────────────────────────────────────────────────────────────────

/** Split one viewer's chronological events into visits on >30 min gaps. */
function splitEvents(events: ShareEvent[]): ShareEvent[][] {
  const sorted = [...events].sort((a, b) => ts(a) - ts(b))
  const visits: ShareEvent[][] = []
  let current: ShareEvent[] = []
  let lastTs = 0
  for (const e of sorted) {
    const t = ts(e)
    if (current.length > 0 && t - lastTs > VISIT_GAP_MS) {
      visits.push(current)
      current = []
    }
    current.push(e)
    lastTs = t
  }
  if (current.length > 0) visits.push(current)
  return visits
}

function visitDurationMs(events: ShareEvent[]): number {
  const beats = events.reduce((acc, e) => acc + (e.duration_ms ?? 0), 0)
  if (beats > 0) return beats
  // No heartbeats landed (very short visit) — fall back to the event span.
  return Math.max(ts(events[events.length - 1]) - ts(events[0]), 0)
}

function scoreVisit(
  durationMs: number,
  distinctItems: number,
  totalItems: number,
  completed: boolean,
  actions: number,
): number {
  const watch = Math.min(durationMs / SCORE_WATCH_CAP_MS, 1)
  const coverage = totalItems > 0 ? Math.min(distinctItems / totalItems, 1) : 0
  return Math.round(40 * watch + 30 * coverage + 20 * (completed ? 1 : 0) + 10 * Math.min(actions / 3, 1))
}

/** Build the ShareVisit list for one viewer's events. */
function buildVisits(events: ShareEvent[], catalog: Map<string, ItemInfo>, totalItems: number): ShareVisit[] {
  return splitEvents(events).map((visitEvents, i) => {
    const itemIds = new Set<string>()
    const itemsViewed: string[] = []
    const topics: string[] = []
    let actions = 0
    let completed = false
    for (const e of visitEvents) {
      if (e.event_type === 'complete') completed = true
      if (ACTION_TYPES.has(e.event_type)) actions += 1
      if (e.item_id && !itemIds.has(e.item_id)) {
        itemIds.add(e.item_id)
        const info = catalog.get(e.item_id)
        itemsViewed.push(info?.title ?? e.item_title ?? e.item_id)
        const topic = info?.topic ?? e.meta?.topic_name
        if (topic && !topics.includes(topic)) topics.push(topic)
      } else if (e.meta?.topic_name && !topics.includes(e.meta.topic_name)) {
        topics.push(e.meta.topic_name)
      }
    }
    const durationMs = visitDurationMs(visitEvents)
    return {
      index: i + 1,
      startedAt: new Date(ts(visitEvents[0])).toISOString(),
      endedAt: new Date(ts(visitEvents[visitEvents.length - 1])).toISOString(),
      durationMs,
      itemsViewed,
      topics,
      events: visitEvents,
      score: scoreVisit(durationMs, itemIds.size, totalItems, completed, actions),
      completed,
    }
  })
}

// ─── Viewers ──────────────────────────────────────────────────────────────────

function buildViewers(
  share: Share,
  recipients: ShareRecipient[],
  events: ShareEvent[],
  alerts: FirstOpenAlert[],
): { viewers: ViewerSummary[]; visitsByViewer: Record<string, ShareVisit[]> } {
  const catalog = itemCatalog(share)
  const byViewer = new Map<string, ShareEvent[]>()
  for (const e of events) {
    const key = viewerKey(e)
    const arr = byViewer.get(key) ?? []
    arr.push(e)
    byViewer.set(key, arr)
  }

  // Coverage denominator: catalog when available, else the widest step reach.
  const totalItems =
    catalog.size > 0
      ? catalog.size
      : Math.max(0, ...events.map((e) => (e.step_index ?? 0) + 1))

  const recipientsById = new Map(recipients.map((r) => [r.id, r]))
  const alertKeys = new Set(alerts.filter((a) => a.shareId === share.id).map((a) => a.viewerKey))
  const gated = (share.gate_mode ?? 'none') !== 'none' || !!share.require_email

  const viewers: ViewerSummary[] = []
  const visitsByViewer: Record<string, ShareVisit[]> = {}

  for (const [key, viewerEvents] of Array.from(byViewer.entries())) {
    const rec = recipientsById.get(key)
    const identityEvent = [...viewerEvents].reverse().find((e) => e.email || e.viewer_name)
    const name = rec?.name ?? identityEvent?.viewer_name ?? null
    const email = rec?.email ?? identityEvent?.email ?? null
    const identified = !!rec || !!email || !!name

    const visits = buildVisits(viewerEvents, catalog, totalItems)
    visitsByViewer[key] = visits

    const totalWatchMs = viewerEvents.reduce((acc, e) => acc + (e.duration_ms ?? 0), 0)
    const watchByItem = new Map<string, number>()
    for (const e of viewerEvents) {
      if (e.item_id && e.duration_ms) watchByItem.set(e.item_id, (watchByItem.get(e.item_id) ?? 0) + e.duration_ms)
    }
    let topItem: ViewerSummary['topItem'] = null
    let topWatch = 0
    for (const [itemId, watch] of Array.from(watchByItem.entries())) {
      if (watch > topWatch) {
        topWatch = watch
        topItem = { id: itemId, title: catalog.get(itemId)?.title ?? viewerEvents.find((e) => e.item_id === itemId)?.item_title ?? itemId }
      }
    }

    const times = viewerEvents.map(ts).filter(Boolean)
    const bestVisit = Math.max(0, ...visits.map((v) => v.score))
    const returnBonus = 5 * Math.max(visits.length - 1, 0)

    viewers.push({
      key,
      name,
      email,
      identified,
      firstOpenAt: times.length ? new Date(Math.min(...times)).toISOString() : null,
      lastSeenAt: times.length ? new Date(Math.max(...times)).toISOString() : null,
      visits: visits.length,
      totalWatchMs,
      topItem,
      completed: viewerEvents.some((e) => e.event_type === 'complete'),
      alertSent: alertKeys.has(key),
      gateSkipped: gated && !identified,
      score: Math.min(bestVisit + returnBonus, 100),
    })
  }

  viewers.sort((a, b) => (b.lastSeenAt ?? '').localeCompare(a.lastSeenAt ?? ''))
  return { viewers, visitsByViewer }
}

// ─── Content by attention ─────────────────────────────────────────────────────

function buildAttention(share: Share, events: ShareEvent[], viewerCount: number): ItemAttention[] {
  const catalog = itemCatalog(share)
  const hasItemEvents = events.some((e) => e.item_id)

  const watchBy = new Map<string, number>()
  const seenBy = new Map<string, Set<string>>()
  const titleBy = new Map<string, { title: string; stepIndex: number | null }>()

  for (const e of events) {
    let bucket: string | null = null
    if (e.item_id) {
      bucket = e.item_id
      if (!titleBy.has(bucket)) {
        titleBy.set(bucket, { title: catalog.get(e.item_id)?.title ?? e.item_title ?? e.item_id, stepIndex: null })
      }
    } else if (!hasItemEvents && e.event_type === 'step_view' && e.step_index != null) {
      // Legacy shares (pre item tracking): bucket by step index.
      bucket = `step:${e.step_index}`
      if (!titleBy.has(bucket)) titleBy.set(bucket, { title: '', stepIndex: e.step_index })
    }
    if (!bucket) continue
    if (e.duration_ms) watchBy.set(bucket, (watchBy.get(bucket) ?? 0) + e.duration_ms)
    const seen = seenBy.get(bucket) ?? new Set<string>()
    seen.add(viewerKey(e))
    seenBy.set(bucket, seen)
  }

  const buckets = new Set(Array.from(watchBy.keys()).concat(Array.from(seenBy.keys())))
  const rows: ItemAttention[] = []
  for (const bucket of Array.from(buckets)) {
    const isLegacy = bucket.startsWith('step:') && !catalog.has(bucket)
    const info = catalog.get(bucket)
    const meta = titleBy.get(bucket)
    const watchMs = watchBy.get(bucket) ?? 0
    const seen = seenBy.get(bucket)?.size ?? 0
    rows.push({
      itemId: isLegacy ? null : bucket,
      stepIndex: isLegacy ? (meta?.stepIndex ?? null) : null,
      title: meta?.title ?? info?.title ?? '',
      topic: info?.topic ?? null,
      kind: info?.kind ?? null,
      thumbnailUrl: info?.thumbnailUrl ?? null,
      watchMs,
      avgWatchMs: seen > 0 ? Math.round(watchMs / seen) : 0,
      viewersSeen: seen,
      pctSeen: viewerCount > 0 ? Math.round((seen / viewerCount) * 100) : 0,
      heat: 0,
    })
  }
  rows.sort((a, b) => b.watchMs - a.watchMs || b.viewersSeen - a.viewersSeen)
  const maxWatch = rows[0]?.watchMs ?? 0
  for (const r of rows) r.heat = maxWatch > 0 ? r.watchMs / maxWatch : 0
  return rows
}

// ─── Drop-off funnel ──────────────────────────────────────────────────────────

function buildFunnel(share: Share, events: ShareEvent[], viewerCount: number): FunnelStage[] {
  if (viewerCount === 0) return []
  const catalog = itemCatalog(share)
  const pct = (n: number) => Math.round((n / viewerCount) * 100)
  const stages: FunnelStage[] = [{ kind: 'opened', label: '', viewers: viewerCount, pct: 100 }]

  const topics = share.hub_snapshot?.content?.topics ?? []
  if (share.target_kind === 'hub' && share.hub_snapshot?.layout === 'stack' && topics.length > 0) {
    for (const tp of topics) {
      const reached = new Set<string>()
      for (const e of events) {
        const inTopic =
          (e.item_id && catalog.get(e.item_id)?.topicId === tp.id) || e.meta?.topic_id === tp.id
        if (inTopic) reached.add(viewerKey(e))
      }
      stages.push({ kind: 'stage', label: tp.name, viewers: reached.size, pct: pct(reached.size) })
    }
  } else if (share.target_kind === 'hub' && catalog.size > 0) {
    // Collections: the first items in display order.
    const ordered = Array.from(catalog.entries()).sort((a, b) => a[1].order - b[1].order).slice(0, 5)
    for (const [itemId, info] of ordered) {
      const reached = new Set(events.filter((e) => e.item_id === itemId).map(viewerKey))
      stages.push({ kind: 'stage', label: info.title, viewers: reached.size, pct: pct(reached.size) })
    }
  } else {
    // Demos / legacy stacks: quartiles of the observed step range.
    const maxStep = Math.max(0, ...events.map((e) => e.step_index ?? 0))
    if (maxStep > 0) {
      for (const q of [25, 50, 75]) {
        const threshold = Math.ceil((q / 100) * maxStep)
        const reached = new Set(
          events.filter((e) => (e.step_index ?? 0) >= threshold).map(viewerKey),
        )
        stages.push({ kind: 'stage', label: `${q}%`, viewers: reached.size, pct: pct(reached.size) })
      }
    }
  }

  const completed = new Set(events.filter((e) => e.event_type === 'complete').map(viewerKey))
  stages.push({ kind: 'completed', label: '', viewers: completed.size, pct: pct(completed.size) })
  return stages
}

// ─── First-open alerts (own notifications, RLS-scoped) ────────────────────────

async function fetchAlerts(client: SupabaseClient, shareId?: string): Promise<FirstOpenAlert[]> {
  try {
    let q = client
      .from('notifications')
      .select('created_at,payload')
      .eq('type', 'share_first_open')
    if (shareId) q = q.eq('payload->>share_id', shareId)
    const { data, error } = await q
    if (error) return []
    return (data ?? [])
      .map((row) => {
        const payload = (row as { payload?: { share_id?: string; viewer_key?: string } }).payload
        return {
          createdAt: Date.parse((row as { created_at: string }).created_at),
          shareId: payload?.share_id ?? '',
          viewerKey: payload?.viewer_key ?? '',
        }
      })
      .filter((a) => a.shareId)
  } catch {
    return []
  }
}

const VIEW_EVENTS = new Set(['open', 'return', 'item_open'])

function localDayKey(ms: number): string {
  const d = new Date(ms)
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${d.getFullYear()}-${m}-${day}`
}

function emptyPulse(): ShareAnalytics['pulse'] {
  const days: ShareAnalytics['pulse']['days'] = []
  for (let i = 6; i >= 0; i--) {
    const d = new Date()
    d.setHours(12, 0, 0, 0)
    d.setDate(d.getDate() - i)
    days.push({ date: localDayKey(d.getTime()), opens: 0 })
  }
  return { days, currentOpens: 0, priorOpens: 0, presented: 0, presentedThisWeek: 0, top: [] }
}

/** Last-7-day view bars and the shares behind them. Computed from events the overview already loaded. */
function buildPulse(shares: Share[], events: ShareEvent[]): ShareAnalytics['pulse'] {
  const pulse = emptyPulse()
  const index = new Map(pulse.days.map((d, i) => [d.date, i]))
  const weekStart = new Date()
  weekStart.setHours(0, 0, 0, 0)
  weekStart.setDate(weekStart.getDate() - 6)
  const priorStart = weekStart.getTime() - 7 * 24 * 60 * 60 * 1000
  const byShare = new Map<string, number>()
  for (const e of events) {
    if (!e.created_at || !VIEW_EVENTS.has(e.event_type)) continue
    const at = ts(e)
    const day = index.get(localDayKey(at))
    if (day != null) {
      pulse.days[day].opens += 1
      pulse.currentOpens += 1
      byShare.set(e.share_id, (byShare.get(e.share_id) ?? 0) + 1)
    } else if (at >= priorStart && at < weekStart.getTime()) {
      pulse.priorOpens += 1
    }
  }
  const presented = new Set<string>()
  const presentedWeek = new Set<string>()
  for (const e of events) {
    if (e.event_type !== 'open' || !e.created_at) continue
    presented.add(e.share_id)
    const day = index.get(localDayKey(ts(e)))
    if (day != null) presentedWeek.add(e.share_id)
  }
  pulse.presented = presented.size
  pulse.presentedThisWeek = presentedWeek.size
  const titles = new Map(shares.map((s) => [s.id, s.title]))
  pulse.top = Array.from(byShare.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([id, views]) => ({ id, title: titles.get(id) || '—', views }))
  return pulse
}

// ─── Overview (dashboard) ─────────────────────────────────────────────────────

/**
 * Load all of the owner's shares/recipients/events (RLS-scoped to them) and
 * compute the dashboard rollups + KPIs for the selected range. Successor of
 * share-service's getShareAnalytics with viewer identity, visit and first-open
 * enrichment for the redesigned Analytics page.
 */
export async function getOverviewAnalytics(
  client: SupabaseClient,
  user: User,
  range: AnalyticsRange,
): Promise<ShareAnalytics> {
  const shares = await listShares(client, user)
  const shareIds = shares.map((s) => s.id)
  const empty: ShareAnalytics = {
    kpis: {
      activeShares: 0, activeSharesDelta: 0, openRatePct: 0, openRateDeltaPts: 0,
      avgWatchMs: 0, avgWatchDeltaMs: 0, needFollowUp: 0, unopened: 0, stalled: 0,
      uniqueViewers: 0, identifiedViewers: 0, anonViewers: 0,
      firstOpens: 0, firstOpensDelta: 0, alertsSent: 0, avgVisitMs: 0, avgVisitDeltaMs: 0,
    },
    rows: [],
    pulse: emptyPulse(),
  }
  if (shareIds.length === 0) return empty

  // Column-trimmed on purpose: the overview never needs meta payloads, and the
  // narrow select also works on databases that haven't run the item migration.
  const [{ data: recData }, { data: evtData }, alerts] = await Promise.all([
    client.from('share_recipients').select('*').in('share_id', shareIds),
    client
      .from('share_events')
      .select('share_id,recipient_id,session_id,email,viewer_name,event_type,step_index,duration_ms,created_at')
      .in('share_id', shareIds),
    fetchAlerts(client),
  ])
  const recipients = (recData ?? []) as ShareRecipient[]
  const events = (evtData ?? []) as ShareEvent[]

  const now = Date.now()
  const recipientsBy = new Map<string, ShareRecipient[]>()
  for (const r of recipients) {
    const arr = recipientsBy.get(r.share_id) ?? []
    arr.push(r)
    recipientsBy.set(r.share_id, arr)
  }
  const eventsBy = new Map<string, ShareEvent[]>()
  for (const e of events) {
    const arr = eventsBy.get(e.share_id) ?? []
    arr.push(e)
    eventsBy.set(e.share_id, arr)
  }

  // Per-share lifetime rollups for the table + follow-up queue.
  const rows: ShareAnalyticsRow[] = shares.map((share) => {
    const recs = recipientsBy.get(share.id) ?? []
    const evts = eventsBy.get(share.id) ?? []
    const viewers = new Set(evts.map(viewerKey))
    const openedViewers = new Set(
      evts
        .filter((e) => e.event_type !== 'lead_capture')
        .map(viewerKey),
    )
    const completedViewers = new Set(evts.filter((e) => e.event_type === 'complete').map(viewerKey))
    const watchByViewer = new Map<string, number>()
    for (const e of evts) {
      if (e.duration_ms) watchByViewer.set(viewerKey(e), (watchByViewer.get(viewerKey(e)) ?? 0) + e.duration_ms)
    }
    const totalWatchMs = Array.from(watchByViewer.values()).reduce((a, b) => a + b, 0)
    const distinctViewers = Math.max(viewers.size, 1)
    const avgWatchMs = Math.round(totalWatchMs / distinctViewers)
    const completionPct = openedViewers.size > 0
      ? Math.round((completedViewers.size / openedViewers.size) * 100)
      : 0
    const lastActivity = evts.length ? Math.max(...evts.map(ts)) : null
    const isInvite = share.audience === 'invite'
    const opens = openedViewers.size
    const status = deriveStatus({
      opened: opens > 0,
      invited: recs.length,
      opens,
      completionPct,
      totalWatchMs,
      lastActivity,
      createdAt: Date.parse(share.created_at),
      now,
    })
    const recipientLabel = isInvite
      ? (recs[0]?.company || recs[0]?.email || (recs.length ? `${recs.length} recipients` : null))
      : null

    // Viewer identities for the avatar stack + first-open cell.
    const recipientsById = new Map(recs.map((r) => [r.id, r]))
    const namedViewers: ShareAnalyticsRow['namedViewers'] = []
    let anonViewers = 0
    const seenKeys = new Set<string>()
    for (const e of evts) {
      const key = viewerKey(e)
      if (seenKeys.has(key)) continue
      seenKeys.add(key)
      const rec = recipientsById.get(key)
      const identity = evts.filter((x) => viewerKey(x) === key && (x.email || x.viewer_name)).pop()
      const name = rec?.name ?? identity?.viewer_name ?? null
      const email = rec?.email ?? identity?.email ?? null
      if (name || email) namedViewers.push({ key, name, email })
      else anonViewers += 1
    }

    const openEvents = evts
      .filter((e) => e.event_type === 'open')
      .sort((a, b) => ts(a) - ts(b))
    const firstOpen = openEvents[0] ?? null
    const firstOpenBy = firstOpen
      ? (recipientsById.get(firstOpen.recipient_id ?? '')?.name ??
         recipientsById.get(firstOpen.recipient_id ?? '')?.email ??
         firstOpen.viewer_name ?? firstOpen.email ?? null)
      : null

    const eventsByKey = new Map<string, ShareEvent[]>()
    for (const e of evts) {
      const arr = eventsByKey.get(viewerKey(e)) ?? []
      arr.push(e)
      eventsByKey.set(viewerKey(e), arr)
    }
    let visitsCount = 0
    for (const viewerEvents of Array.from(eventsByKey.values())) visitsCount += splitEvents(viewerEvents).length

    return {
      share,
      recipientsTotal: recs.length,
      opens,
      views: viewers.size,
      avgWatchMs,
      totalWatchMs,
      completionPct,
      lastActivityAt: lastActivity ? new Date(lastActivity).toISOString() : null,
      status,
      recipientLabel,
      namedViewers,
      anonViewers,
      firstOpenAt: firstOpen?.created_at ?? null,
      firstOpenBy,
      visitsCount,
      notifyOnFirstOpen: share.notify_on_first_open ?? true,
    }
  })

  // Windowed KPIs (current vs prior period for deltas).
  const winStart = rangeStart(range, now)
  const winLen = range === 'all' ? now : now - winStart
  const priorStart = winStart - winLen
  const inWindow = (ms: number, start: number, end: number) => ms >= start && ms < end

  function windowKpis(start: number, end: number) {
    const winEvents = events.filter((e) => e.created_at && inWindow(ts(e), start, end))
    const winRecipients = recipients.filter((r) => inWindow(Date.parse(r.invited_at), start, end))
    const opened = new Set(winEvents.filter((e) => e.event_type === 'open' || e.event_type === 'return').map(viewerKey))
    const reach = winRecipients.length || opened.size || 1
    const openRatePct = Math.round((opened.size / reach) * 100)
    const watchByViewer = new Map<string, number>()
    for (const e of winEvents) {
      if (e.duration_ms) watchByViewer.set(viewerKey(e), (watchByViewer.get(viewerKey(e)) ?? 0) + e.duration_ms)
    }
    const viewers = watchByViewer.size || 1
    const avgWatchMs = Math.round(Array.from(watchByViewer.values()).reduce((a, b) => a + b, 0) / viewers)
    const createdActive = shares.filter(
      (s) => s.status === 'active' && inWindow(Date.parse(s.created_at), start, end),
    ).length

    // Visit-based KPIs: split each viewer's windowed events per share.
    const perViewerShare = new Map<string, ShareEvent[]>()
    for (const e of winEvents) {
      const key = `${e.share_id}:${viewerKey(e)}`
      const arr = perViewerShare.get(key) ?? []
      arr.push(e)
      perViewerShare.set(key, arr)
    }
    let visits = 0
    let totalWatch = 0
    for (const evs of Array.from(perViewerShare.values())) {
      visits += splitEvents(evs).length
      totalWatch += evs.reduce((acc, e) => acc + (e.duration_ms ?? 0), 0)
    }
    const avgVisitMs = visits > 0 ? Math.round(totalWatch / visits) : 0

    const firstOpens = winEvents.filter((e) => e.event_type === 'open').length

    return { openRatePct, avgWatchMs, createdActive, avgVisitMs, firstOpens }
  }

  const cur = windowKpis(winStart, now)
  const prior = range === 'all'
    ? { openRatePct: 0, avgWatchMs: 0, createdActive: 0, avgVisitMs: 0, firstOpens: 0 }
    : windowKpis(priorStart, winStart)

  const stalled = rows.filter((r) => r.status === 'stalled').length
  const unopened = rows.filter((r) => r.share.audience === 'invite' && r.opens === 0).length
  const needFollowUp = rows.filter((r) => r.status === 'stalled' || r.status === 'hot').length

  // Unique viewers across the range, with the identified/anonymous split.
  const windowedEvents = range === 'all' ? events : events.filter((e) => ts(e) >= winStart)
  const recipientIds = new Set(recipients.map((r) => r.id))
  const identifiedKeys = new Set<string>()
  const allKeys = new Set<string>()
  for (const e of windowedEvents) {
    const key = viewerKey(e)
    allKeys.add(key)
    if (recipientIds.has(key) || e.email || e.viewer_name) identifiedKeys.add(key)
  }

  const alertsSent = alerts.filter((a) => range === 'all' || a.createdAt >= winStart).length

  return {
    pulse: buildPulse(shares, events),
    kpis: {
      activeShares: shares.filter((s) => s.status === 'active').length,
      activeSharesDelta: cur.createdActive,
      openRatePct: cur.openRatePct,
      openRateDeltaPts: cur.openRatePct - prior.openRatePct,
      avgWatchMs: cur.avgWatchMs,
      avgWatchDeltaMs: cur.avgWatchMs - prior.avgWatchMs,
      needFollowUp,
      unopened,
      stalled,
      uniqueViewers: allKeys.size,
      identifiedViewers: identifiedKeys.size,
      anonViewers: allKeys.size - identifiedKeys.size,
      firstOpens: cur.firstOpens,
      firstOpensDelta: cur.firstOpens - prior.firstOpens,
      alertsSent,
      avgVisitMs: cur.avgVisitMs,
      avgVisitDeltaMs: cur.avgVisitMs - prior.avgVisitMs,
    },
    rows,
  }
}

// ─── Share detail (drill-in) ──────────────────────────────────────────────────

/** Full rollup for one share: viewers, visits, attention ranking and funnel. */
export async function getShareDetail(
  client: SupabaseClient,
  user: User,
  shareId: string,
): Promise<ShareDetail | null> {
  const { data: shareRow, error } = await client
    .from('shares')
    .select('*')
    .eq('id', shareId)
    .eq('user_id', user.id)
    .maybeSingle()
  if (error || !shareRow) return null
  const share = shareRow as Share

  const [{ data: recData }, { data: evtData }, alerts] = await Promise.all([
    client.from('share_recipients').select('*').eq('share_id', shareId),
    client.from('share_events').select('*').eq('share_id', shareId).order('created_at', { ascending: true }),
    fetchAlerts(client, shareId),
  ])
  const recipients = (recData ?? []) as ShareRecipient[]
  const events = (evtData ?? []) as ShareEvent[]

  const { viewers, visitsByViewer } = buildViewers(share, recipients, events, alerts)

  const visitsCount = Object.values(visitsByViewer).reduce((acc, v) => acc + v.length, 0)
  const totalWatchMs = events.reduce((acc, e) => acc + (e.duration_ms ?? 0), 0)
  const avgVisitMs = visitsCount > 0 ? Math.round(totalWatchMs / visitsCount) : 0
  const completed = viewers.filter((v) => v.completed).length
  const completionPct = viewers.length > 0 ? Math.round((completed / viewers.length) * 100) : 0

  // Visits trend: last 7 days vs the 7 before.
  const now = Date.now()
  const countVisitsIn = (start: number, end: number) => {
    let n = 0
    for (const visits of Object.values(visitsByViewer)) {
      n += visits.filter((v) => {
        const t = Date.parse(v.startedAt)
        return t >= start && t < end
      }).length
    }
    return n
  }
  const cur = countVisitsIn(now - 7 * DAY, now)
  const prev = countVisitsIn(now - 14 * DAY, now - 7 * DAY)
  const visitsDeltaPct = prev > 0 ? Math.round(((cur - prev) / prev) * 100) : 0

  return {
    share,
    viewers,
    identifiedCount: viewers.filter((v) => v.identified).length,
    anonCount: viewers.filter((v) => !v.identified).length,
    visitsCount,
    visitsDeltaPct,
    avgVisitMs,
    completionPct,
    attention: buildAttention(share, events, viewers.length),
    funnel: buildFunnel(share, events, viewers.length),
    visitsByViewer,
  }
}

// ─── Session replay (phase 2) ─────────────────────────────────────────────────

/** An absolute-timestamped replay sample flattened from the stored batches. */
interface AbsSample {
  ts: number
  k: 'm' | 's' | 'c'
  x: number
  y: number
}

/** Assemble one visit's replay from its events + the cursor samples in its window. */
function buildVisitReplay(visit: ShareVisit, share: Share, samples: AbsSample[], aspect: number): VisitReplay {
  const catalog = itemCatalog(share)
  const start = Date.parse(visit.startedAt)
  const end = Date.parse(visit.endedAt)
  const rel = (ts: number) => Math.max(0, ts - start)

  const cursor: ReplayPoint[] = []
  const scroll: ReplayPoint[] = []
  const clicks: ReplayPoint[] = []
  // A small pad absorbs the offset between heartbeat- and pointer-clock flushes.
  for (const s of samples) {
    if (s.ts < start - 2000 || s.ts > end + 2000) continue
    const p = { t: rel(s.ts), x: s.x, y: s.y }
    if (s.k === 'm') cursor.push(p)
    else if (s.k === 's') scroll.push(p)
    else clicks.push(p)
  }
  cursor.sort((a, b) => a.t - b.t)
  scroll.sort((a, b) => a.t - b.t)
  clicks.sort((a, b) => a.t - b.t)

  // Peak watch percentage per item, for the scene progress bar.
  const maxPctByItem = new Map<string, number>()
  for (const e of visit.events) {
    if (e.event_type === 'item_progress' && e.item_id) {
      const pct = e.meta?.pct ?? 0
      maxPctByItem.set(e.item_id, Math.max(maxPctByItem.get(e.item_id) ?? 0, pct))
    }
  }

  // Scenes: a "home" span until the first item, then one span per item_open.
  const opens = visit.events.filter((e) => e.event_type === 'item_open' && e.item_id)
  const wallMs = Math.max(end - start, visit.durationMs, cursor.at(-1)?.t ?? 0, scroll.at(-1)?.t ?? 0)
  const scenes: ReplayScene[] = []
  const homeEnd = opens.length ? rel(ts(opens[0])) : wallMs
  scenes.push({ fromMs: 0, toMs: homeEnd, itemId: null, title: '', topic: null, kind: null, thumbnailUrl: null, maxPct: 0 })
  opens.forEach((e, i) => {
    const from = rel(ts(e))
    const to = i + 1 < opens.length ? rel(ts(opens[i + 1])) : wallMs
    const info = e.item_id ? catalog.get(e.item_id) : undefined
    scenes.push({
      fromMs: from,
      toMs: Math.max(to, from + 400),
      itemId: e.item_id ?? null,
      title: info?.title ?? e.item_title ?? '',
      topic: info?.topic ?? e.meta?.topic_name ?? null,
      kind: info?.kind ?? null,
      thumbnailUrl: info?.thumbnailUrl ?? null,
      maxPct: e.item_id ? (maxPctByItem.get(e.item_id) ?? 0) : 0,
    })
  })

  const markers: ReplayMarker[] = []
  for (const e of visit.events) {
    const t = rel(ts(e))
    const title = e.item_title ?? (e.item_id ? catalog.get(e.item_id)?.title ?? '' : '')
    if (e.event_type === 'open' || e.event_type === 'return') markers.push({ t, kind: 'open', label: '' })
    else if (e.event_type === 'item_open') markers.push({ t, kind: 'item', label: title })
    else if (e.event_type === 'download') markers.push({ t, kind: 'download', label: title })
    else if (e.event_type === 'cta_click') markers.push({ t, kind: 'cta', label: e.meta?.slot ?? '' })
    else if (e.event_type === 'lead_capture') markers.push({ t, kind: 'lead', label: '' })
    else if (e.event_type === 'complete') markers.push({ t, kind: 'complete', label: '' })
  }
  markers.sort((a, b) => a.t - b.t)

  return {
    visitIndex: visit.index,
    durationMs: Math.max(wallMs, 1000),
    aspect,
    cursor,
    clicks,
    scroll,
    scenes,
    markers,
    hasCursor: cursor.length > 0,
  }
}

/**
 * Load the replay batches for one viewer's sessions and assemble a VisitReplay
 * per visit. Cursor/scroll/click come from the batches; scenes and markers are
 * reconstructed from the visit's semantic events so a pre-phase-2 visit (no
 * batches) still replays as a scene walk-through (hasCursor = false).
 */
export async function getViewerReplay(
  client: SupabaseClient,
  _user: User,
  shareId: string,
  share: Share,
  visits: ShareVisit[],
  sessionIds: string[],
): Promise<VisitReplay[]> {
  let samples: AbsSample[] = []
  let aspect = 16 / 10
  if (sessionIds.length > 0) {
    const { data } = await client
      .from('share_replay_batches')
      .select('base_ms, viewport_w, viewport_h, samples')
      .eq('share_id', shareId)
      .in('session_id', sessionIds)
    const batches = (data ?? []) as (ShareReplayBatch & { base_ms: number })[]
    for (const b of batches) {
      if (b.viewport_w && b.viewport_h) {
        const a = b.viewport_w / b.viewport_h
        if (a > 0.4 && a < 3) aspect = a
      }
      for (const s of b.samples ?? []) {
        samples.push({ ts: b.base_ms + s.t, k: s.k, x: s.x / 1000, y: s.y / 1000 })
      }
    }
    samples.sort((a, b) => a.ts - b.ts)
  }
  return visits.map((v) => buildVisitReplay(v, share, samples, aspect))
}

/** Format milliseconds as "3:42" (m:ss) for visit durations, per the mock. */
export function formatClock(ms: number): string {
  if (!ms || ms < 1000) return '0:00'
  const total = Math.round(ms / 1000)
  const m = Math.floor(total / 60)
  const s = total % 60
  return `${m}:${s.toString().padStart(2, '0')}`
}
