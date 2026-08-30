import type { SupabaseClient, User } from '@supabase/supabase-js'
import type { DemoEvent } from '@/lib/types'
import type { DemoWithSteps } from './types'
import { assembleDemo } from './demo-service'
import type { HubSnapshot } from './hub-types'
import { type BrandProfile, toBrandSnapshot } from './brand-types'
import {
  type Share,
  type ShareRecipient,
  type ShareEvent,
  type ShareReplayBatch,
  type ShareTargetKind,
  type ShareAudience,
  type ShareGateMode,
  type SharePresentation,
  type ResolvedShare,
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
  /** Gate allowlist of email domains; null/empty = any domain. */
  allowedEmailDomains?: string[] | null
  /** Creator's own domain: always passes the gate, never shown to viewers. */
  ownerEmailDomain?: string | null
  /** Event presentation mode (stack hub shares); null = normal link. */
  presentation?: SharePresentation | null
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
  if (input.allowedEmailDomains !== undefined)
    row.allowed_email_domains = input.allowedEmailDomains?.length ? input.allowedEmailDomains : null
  if (input.ownerEmailDomain !== undefined) row.owner_email_domain = input.ownerEmailDomain
  if (input.presentation !== undefined) row.presentation = input.presentation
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

/** ' John@Mail.Example.org ' → 'mail.example.org'; null when there is no domain part. */
export function emailDomain(email: string | null | undefined): string | null {
  if (!email) return null
  const at = email.lastIndexOf('@')
  const domain = at >= 0 ? email.slice(at + 1).trim().toLowerCase() : ''
  return domain.includes('.') ? domain : null
}

/**
 * Owner-typed allowlist → clean domains: split on commas/semicolons/whitespace,
 * keep the part after the last '@' (tolerates '@acme.com' and pasted full
 * emails), lowercase, drop empty/dot-less tokens and duplicates.
 */
export function normalizeEmailDomains(raw: string): string[] {
  const out: string[] = []
  for (const token of raw.split(/[\s,;]+/)) {
    const domain = emailDomain(token.includes('@') ? token : `@${token}`)
    if (domain && !out.includes(domain)) out.push(domain)
  }
  return out
}

/** True when the list is empty/null, or the email's domain equals an entry or is a subdomain of one. */
export function emailMatchesDomains(email: string, domains: string[] | null | undefined): boolean {
  if (!domains || domains.length === 0) return true
  const domain = emailDomain(email)
  if (!domain) return false
  return domains.some((d) => {
    const allowed = d.toLowerCase()
    return domain === allowed || domain.endsWith(`.${allowed}`)
  })
}

interface ShareSettings {
  slug?: string | null
  expiresAt?: string | null
  requireEmail?: boolean
  gateMode?: ShareGateMode
  allowedEmailDomains?: string[] | null
  ownerEmailDomain?: string | null
  presentation?: SharePresentation | null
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
  if (settings.allowedEmailDomains !== undefined)
    patch.allowed_email_domains = settings.allowedEmailDomains?.length ? settings.allowedEmailDomains : null
  if (settings.ownerEmailDomain !== undefined) patch.owner_email_domain = settings.ownerEmailDomain
  if (settings.presentation !== undefined) patch.presentation = settings.presentation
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

/**
 * demo id → newest active share id, for the library cards' analytics quick
 * button (mirrors the hubs' shareId gate). Quiet empty map on error — a
 * failure only disables the button, never the card.
 */
export async function getDemoShareMap(
  client: SupabaseClient | null,
  user: User | null,
): Promise<Map<string, string>> {
  const map = new Map<string, string>()
  if (!client || !user) return map
  try {
    const { data, error } = await client
      .from('shares')
      .select('id, demo_id, created_at')
      .eq('user_id', user.id)
      .eq('status', 'active')
      .not('demo_id', 'is', null)
      .order('created_at', { ascending: false })
    if (error) return map
    for (const row of (data ?? []) as { id: string; demo_id: string }[]) {
      if (!map.has(row.demo_id)) map.set(row.demo_id, row.id)
    }
    return map
  } catch {
    return map
  }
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
    allowed_email_domains: (row.allowed_email_domains as string[] | null) ?? null,
    owner_email_domain: (row.owner_email_domain as string | null) ?? null,
    presentation: (row.presentation as SharePresentation | null) ?? null,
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

/**
 * Fetch a PUBLISHED demo by id for a demo share (anon, via public-read RLS).
 * Assembled by demo-service's shared mapper so the /s player receives the exact
 * same step shape as the editor preview and the /d player — a previous local
 * mapping here dropped `media_kind`/`clip`, silencing Video Mix clips into
 * static stills on shared links.
 */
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
  return assembleDemo(data as Record<string, unknown>)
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

/** Insert a coalesced replay batch (anon-allowed). Best-effort; never throws. */
export async function logReplayBatch(
  client: SupabaseClient,
  batch: ShareReplayBatch,
): Promise<void> {
  try {
    await client.from('share_replay_batches').insert({
      share_id: batch.share_id,
      recipient_id: batch.recipient_id ?? null,
      session_id: batch.session_id,
      seq: batch.seq,
      base_ms: batch.base_ms,
      viewport_w: batch.viewport_w ?? null,
      viewport_h: batch.viewport_h ?? null,
      samples: batch.samples,
    })
  } catch {
    // Replay is best-effort — a dropped batch just shortens the reconstruction.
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

// Analytics aggregation moved to analytics-service.ts (getOverviewAnalytics /
// getShareDetail) when the Analytics page gained viewer/visit drill-ins.

/** Format milliseconds as "12m 40s" / "50s" for the dashboard. */
export function formatWatch(ms: number): string {
  if (!ms || ms < 1000) return '—'
  const total = Math.round(ms / 1000)
  const m = Math.floor(total / 60)
  const s = total % 60
  return m > 0 ? `${m}m ${s.toString().padStart(2, '0')}s` : `${s}s`
}
