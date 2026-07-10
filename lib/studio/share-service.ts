import type { SupabaseClient, User } from '@supabase/supabase-js'
import type { DemoEvent } from '@/lib/types'
import type { DemoWithSteps } from './types'
import type { HubSnapshot } from './hub-types'
import { type BrandProfile, toBrandSnapshot } from './brand-types'
import {
  type Share,
  type ShareRecipient,
  type ShareEvent,
  type ShareTargetKind,
  type ShareAudience,
  type ShareGateMode,
  type ResolvedShare,
  type AnalyticsRange,
  type FollowUpStatus,
  type ShareAnalytics,
  type ShareAnalyticsRow,
} from './share-types'

// CRUD + analytics for the Sharing feature. Follows the graceful-degradation
// style of demo-service.ts / config-service.ts: every call guards on a
// possibly-null Supabase client and resolves to a safe empty value offline.

/** Build the public recipient URL for a token (honors trailingSlash routing). */
export function shareLink(token: string): string {
  if (typeof window === 'undefined') return `/s/?token=${token}`
  return `${window.location.origin}/s/?token=${token}`
}

// ─── Owner-side: create / list / revoke ──────────────────────────────────────

interface CreateShareInput {
  targetKind: ShareTargetKind
  audience: ShareAudience
  title: string
  /** Required when targetKind === 'demo'. */
  demoId?: string
  /** Required when targetKind === 'stack' — the resolved DemoEvent to snapshot. */
  stack?: DemoEvent
  /** Required when targetKind === 'hub' — the hub row id (live ref). */
  hubId?: string
  /** Required when targetKind === 'hub' — the frozen HubSnapshot. */
  hubSnapshot?: HubSnapshot
  /** Optional brand profile to freeze into the share for a personalized landing page. */
  brand?: BrandProfile | null
  /** Optional readable custom link. */
  slug?: string | null
  /** Optional expiry (ISO string); null = never. */
  expiresAt?: string | null
  /** Force an email gate before viewing (lead capture / access control). */
  requireEmail?: boolean
  /** Viewer gate mode; when set it also drives require_email (kept in sync). */
  gateMode?: ShareGateMode
}

/** Thrown when a chosen custom slug collides with an existing one. */
export class SlugTakenError extends Error {
  constructor() {
    super('slug-taken')
    this.name = 'SlugTakenError'
  }
}

/** Postgres unique-violation code, surfaced by Supabase on slug collisions. */
const UNIQUE_VIOLATION = '23505'

export async function createShare(
  client: SupabaseClient,
  user: User,
  input: CreateShareInput,
): Promise<Share> {
  const row: Record<string, unknown> = {
    user_id: user.id,
    target_kind: input.targetKind,
    audience: input.audience,
    title: input.title || 'Untitled share',
  }
  if (input.targetKind === 'demo') row.demo_id = input.demoId
  else if (input.targetKind === 'hub') {
    row.hub_id = input.hubId
    row.hub_snapshot = input.hubSnapshot
  } else row.stack_snapshot = input.stack
  if (input.brand) {
    row.brand_profile_id = input.brand.id
    row.brand_snapshot = toBrandSnapshot(input.brand)
  }
  if (input.slug !== undefined) row.slug = normalizeSlug(input.slug)
  if (input.expiresAt !== undefined) row.expires_at = input.expiresAt
  if (input.requireEmail !== undefined) row.require_email = input.requireEmail
  if (input.gateMode !== undefined) {
    row.gate_mode = input.gateMode
    row.require_email = input.gateMode !== 'none'
  }
  const { data, error } = await client.from('shares').insert(row).select('*').single()
  if (error) {
    if (error.code === UNIQUE_VIOLATION) throw new SlugTakenError()
    throw error
  }
  return data as Share
}

/** Normalize a user-typed slug: lowercase, spaces→dashes, strip unsafe chars. */
export function normalizeSlug(slug: string | null | undefined): string | null {
  if (!slug) return null
  const clean = slug
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
  return clean || null
}

interface ShareSettings {
  slug?: string | null
  expiresAt?: string | null
  requireEmail?: boolean
  gateMode?: ShareGateMode
}

/** Patch the external-control columns on an existing share (owner-scoped via RLS). */
export async function updateShareSettings(
  client: SupabaseClient,
  id: string,
  settings: ShareSettings,
): Promise<void> {
  const patch: Record<string, unknown> = { updated_at: new Date().toISOString() }
  if (settings.slug !== undefined) patch.slug = normalizeSlug(settings.slug)
  if (settings.expiresAt !== undefined) patch.expires_at = settings.expiresAt
  if (settings.requireEmail !== undefined) patch.require_email = settings.requireEmail
  if (settings.gateMode !== undefined) {
    patch.gate_mode = settings.gateMode
    patch.require_email = settings.gateMode !== 'none'
  }
  const { error } = await client.from('shares').update(patch).eq('id', id)
  if (error) {
    if (error.code === UNIQUE_VIOLATION) throw new SlugTakenError()
    throw error
  }
}

/**
 * Find this owner's existing ACTIVE public share for a target (demo by id, or
 * stack by its snapshot id) so the modal can show/edit the current link instead
 * of minting a new one each open.
 */
export async function findPublicShare(
  client: SupabaseClient,
  user: User,
  target:
    | { kind: 'demo'; demoId: string }
    | { kind: 'stack'; stackId: string }
    | { kind: 'hub'; hubId: string },
): Promise<Share | null> {
  const all = await listShares(client, user)
  return (
    all.find(
      (s) =>
        s.status === 'active' &&
        s.audience === 'public' &&
        s.target_kind === target.kind &&
        (target.kind === 'demo'
          ? s.demo_id === target.demoId
          : target.kind === 'hub'
            ? s.hub_id === target.hubId
            : s.stack_snapshot?.id === target.stackId),
    ) ?? null
  )
}

/** Re-snapshot a stack share with the current DemoEvent (closes a Phase-1 deferral). */
export async function updateShareSnapshot(
  client: SupabaseClient,
  id: string,
  stack: DemoEvent,
): Promise<void> {
  const { error } = await client
    .from('shares')
    .update({ stack_snapshot: stack, updated_at: new Date().toISOString() })
    .eq('id', id)
  if (error) throw error
}

/** Re-freeze a hub share so the public link reflects the latest edits. */
export async function updateHubShareSnapshot(
  client: SupabaseClient,
  id: string,
  snapshot: HubSnapshot,
): Promise<void> {
  const { error } = await client
    .from('shares')
    .update({ hub_snapshot: snapshot, updated_at: new Date().toISOString() })
    .eq('id', id)
  if (error) throw error
}

/** Re-email invited recipients who haven't opened yet (dashboard "nudge" action). */
export async function resendInvite(client: SupabaseClient, shareId: string): Promise<number> {
  const { data, error } = await client.functions.invoke('send-share-invite', {
    body: { shareId, resend: true },
  })
  if (error) throw error
  return (data as { sent?: number })?.sent ?? 0
}

export async function listShares(client: SupabaseClient, user: User): Promise<Share[]> {
  const { data, error } = await client
    .from('shares')
    .select('*')
    .eq('user_id', user.id)
    .order('created_at', { ascending: false })
  if (error) throw error
  return (data ?? []) as Share[]
}

export async function revokeShare(client: SupabaseClient, id: string): Promise<void> {
  const { error } = await client
    .from('shares')
    .update({ status: 'revoked', updated_at: new Date().toISOString() })
    .eq('id', id)
  if (error) throw error
}

export async function listRecipients(
  client: SupabaseClient,
  shareId: string,
): Promise<ShareRecipient[]> {
  const { data, error } = await client
    .from('share_recipients')
    .select('*')
    .eq('share_id', shareId)
    .order('invited_at', { ascending: true })
  if (error) throw error
  return (data ?? []) as ShareRecipient[]
}

/**
 * Send invitations for a share via the send-share-invite Edge Function. The
 * function (service role) writes share_recipients rows and emails each recipient
 * a per-recipient link. Returns the number sent.
 */
export async function sendShareInvite(
  client: SupabaseClient,
  shareId: string,
  recipients: { email: string; name?: string; company?: string }[],
  message?: string,
): Promise<number> {
  const { data, error } = await client.functions.invoke('send-share-invite', {
    body: { shareId, recipients, message },
  })
  if (error) throw error
  return (data as { sent?: number })?.sent ?? recipients.length
}

// ─── Recipient-side: resolve token + render + track ──────────────────────────

/**
 * Resolve an ACTIVE share by its token via a token-gated SECURITY DEFINER RPC.
 * Direct SELECT on `shares` is owner-only (no broad public-read policy), so this
 * is the sole anon read path and returns only viewer-safe fields (no user_id).
 */
export async function getShareByToken(
  client: SupabaseClient,
  token: string,
): Promise<Share | null> {
  const { data, error } = await client.rpc('get_share_by_token', { p_token: token })
  const row = Array.isArray(data) ? data[0] : data
  if (error || !row) return null
  return {
    id: row.id,
    title: row.title,
    target_kind: row.target_kind,
    audience: row.audience,
    demo_id: row.demo_id ?? null,
    stack_snapshot: row.stack_snapshot ?? null,
    hub_snapshot: row.hub_snapshot ?? null,
    brand_snapshot: row.brand_snapshot ?? null,
    slug: row.slug ?? null,
    require_email: row.require_email ?? false,
    gate_mode: (row.gate_mode as ShareGateMode | null) ?? (row.require_email ? 'email' : 'none'),
    // Fields not exposed to viewers (kept for type-compatibility only).
    user_id: '',
    share_token: token,
    brand_profile_id: null,
    expires_at: null,
    status: 'active',
    created_at: '',
    updated_at: '',
  } as Share
}

/**
 * Resolve a token from the recipient link. Tries the per-recipient token first
 * (an invite link) via the token-gated RPC; falls back to treating it as a
 * share_token (a public link).
 */
export async function resolveShare(
  client: SupabaseClient,
  token: string,
): Promise<ResolvedShare | null> {
  try {
    const { data } = await client.rpc('get_recipient_by_token', { p_token: token })
    const row = Array.isArray(data) ? data[0] : data
    if (row?.share_token) {
      const share = await getShareByToken(client, row.share_token)
      if (!share) return null
      return {
        share,
        recipient: { id: row.recipient_id, email: row.email, name: row.recipient_name ?? null },
      }
    }
  } catch {
    // RPC missing or errored — fall through to public-link resolution.
  }
  const share = await getShareByToken(client, token)
  return share ? { share, recipient: null } : null
}

/** Fetch a PUBLISHED demo by id for a demo share (anon, via public-read RLS). */
export async function getPublishedDemoById(
  client: SupabaseClient,
  demoId: string,
): Promise<DemoWithSteps | null> {
  const { data, error } = await client
    .from('demos')
    .select('*, demo_steps(*)')
    .eq('id', demoId)
    .eq('status', 'published')
    .single()
  if (error || !data) return null
  const { demo_steps, ...demo } = data as Record<string, unknown>
  const rawSteps = (demo_steps as Record<string, unknown>[] | undefined) ?? []
  const steps = rawSteps
    .map((s) => ({
      id: s.id as string,
      position: (s.position as number) ?? 0,
      image_url: s.image_url as string,
      image_width: (s.image_width as number) ?? undefined,
      image_height: (s.image_height as number) ?? undefined,
      title: (s.title as string) ?? undefined,
      caption: (s.caption as string) ?? undefined,
      hotspots: Array.isArray(s.hotspots) ? (s.hotspots as DemoWithSteps['steps'][number]['hotspots']) : [],
      section_id: (s.section_id as string) ?? undefined,
      zoom: (s.zoom as DemoWithSteps['steps'][number]['zoom']) ?? undefined,
      ai_meta: (s.ai_meta as Record<string, unknown> | null) ?? null,
    }))
    .sort((a, b) => a.position - b.position)
  const sections = Array.isArray((demo as Record<string, unknown>).sections)
    ? ((demo as Record<string, unknown>).sections as DemoWithSteps['sections'])
    : []
  return { ...(demo as unknown as DemoWithSteps), sections, steps }
}

/** Insert a tracking event (anon-allowed). Best-effort; never throws to the UI. */
export async function logShareEvent(
  client: SupabaseClient,
  event: ShareEvent,
): Promise<void> {
  try {
    const row: Record<string, unknown> = {
      share_id: event.share_id,
      recipient_id: event.recipient_id ?? null,
      session_id: event.session_id,
      email: event.email ?? null,
      viewer_name: event.viewer_name ?? null,
      event_type: event.event_type,
      step_index: event.step_index ?? null,
      duration_ms: event.duration_ms ?? null,
    }
    // Enrichment columns (20260710000001) — sent only when set, so a database
    // that hasn't run the migration yet still accepts the basic events.
    if (event.item_id != null) {
      row.item_id = event.item_id
      row.item_title = event.item_title ?? null
    }
    if (event.meta != null) row.meta = event.meta
    await client.from('share_events').insert(row)
  } catch {
    // analytics are best-effort — swallow failures so playback is unaffected.
  }
}

/** Flip the per-share "alert on first open" switch (owner-scoped via RLS). */
export async function setShareNotify(
  client: SupabaseClient,
  id: string,
  on: boolean,
): Promise<void> {
  const { error } = await client
    .from('shares')
    .update({ notify_on_first_open: on, updated_at: new Date().toISOString() })
    .eq('id', id)
  if (error) throw error
}

// ─── Analytics aggregation (client-side over RLS-protected owner rows) ────────

const DAY = 24 * 60 * 60 * 1000

function rangeStart(range: AnalyticsRange, now: number): number {
  if (range === '7d') return now - 7 * DAY
  if (range === '30d') return now - 30 * DAY
  return 0
}

/** A viewer is keyed by recipient (invite) or anonymous session (public). */
function viewerKey(e: ShareEvent): string {
  return e.recipient_id || e.session_id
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

/**
 * Load all of the owner's shares/recipients/events (RLS-scoped to them) and
 * compute the dashboard rollups + KPIs for the selected range. Aggregating in
 * the client keeps the event log server-side-protected and fully type-checked;
 * Phase 1 data volumes are modest.
 */
export async function getShareAnalytics(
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
    },
    rows: [],
  }
  if (shareIds.length === 0) return empty

  const [{ data: recData }, { data: evtData }] = await Promise.all([
    client.from('share_recipients').select('*').in('share_id', shareIds),
    client.from('share_events').select('*').in('share_id', shareIds),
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
      evts.filter((e) => e.event_type === 'open' || e.event_type === 'return' || e.event_type === 'step_view').map(viewerKey),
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
    const lastActivity = evts.length
      ? Math.max(...evts.map((e) => (e.created_at ? Date.parse(e.created_at) : 0)))
      : null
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
    }
  })

  // Windowed KPIs (current vs prior period for deltas).
  const winStart = rangeStart(range, now)
  const winLen = range === 'all' ? now : now - winStart
  const priorStart = winStart - winLen
  const inWindow = (ms: number, start: number, end: number) => ms >= start && ms < end

  function windowKpis(start: number, end: number) {
    const winEvents = events.filter((e) => e.created_at && inWindow(Date.parse(e.created_at), start, end))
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
    return { openRatePct, avgWatchMs, createdActive }
  }

  const cur = windowKpis(winStart, now)
  const prior = range === 'all' ? { openRatePct: 0, avgWatchMs: 0, createdActive: 0 } : windowKpis(priorStart, winStart)

  const stalled = rows.filter((r) => r.status === 'stalled').length
  const unopened = rows.filter((r) => r.share.audience === 'invite' && r.opens === 0).length
  const needFollowUp = rows.filter((r) => r.status === 'stalled' || r.status === 'hot').length

  return {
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
    },
    rows,
  }
}

/** Format milliseconds as "12m 40s" / "50s" for the dashboard. */
export function formatWatch(ms: number): string {
  if (!ms || ms < 1000) return '—'
  const total = Math.round(ms / 1000)
  const m = Math.floor(total / 60)
  const s = total % 60
  return m > 0 ? `${m}m ${s.toString().padStart(2, '0')}s` : `${s}s`
}
