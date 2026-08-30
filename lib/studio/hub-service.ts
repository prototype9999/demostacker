import type { SupabaseClient, User } from '@supabase/supabase-js'
import type { AppConfig, DemoEvent, OfflineBoothConfig } from '@/lib/types'
import { loadConfig, saveConfig } from '@/lib/config-service'
import {
  type Hub,
  type HubBrand,
  type HubContent,
  type HubItem,
  type HubLayout,
  type HubPage,
  type HubSnapshot,
  type HubStatus,
  toDemoEvent,
  toHubSnapshot,
} from './hub-types'
import type { CollabShare } from './collab-service'

// CRUD + engagement rollups for Content Hubs. Follows the graceful-degradation
// style of demo-service.ts / config-service.ts: without Supabase the feature
// still works locally — hubs live in a per-user localStorage cache, and
// org/shared/engagement reads resolve to safe empties.

function generateId() {
  return Math.random().toString(36).slice(2, 10)
}

// ─── Offline cache (null-client fallback + write-through) ────────────────────

const CACHE_PREFIX = 'demostacker_hubs'

function cacheKey(user: User | null): string {
  return user ? `${CACHE_PREFIX}:${user.id}` : CACHE_PREFIX
}

function readCache(user: User | null): Hub[] {
  try {
    const raw = localStorage.getItem(cacheKey(user))
    if (raw) return JSON.parse(raw) as Hub[]
  } catch {}
  return []
}

function writeCache(user: User | null, hubs: Hub[]): void {
  try {
    localStorage.setItem(cacheKey(user), JSON.stringify(hubs))
  } catch {}
}

function upsertCache(user: User | null, hub: Hub): void {
  const hubs = readCache(user)
  const i = hubs.findIndex((h) => h.id === hub.id)
  if (i >= 0) hubs[i] = hub
  else hubs.unshift(hub)
  writeCache(user, hubs)
}

function patchCache(user: User | null, id: string, patch: Partial<Hub>): void {
  const hubs = readCache(user)
  const i = hubs.findIndex((h) => h.id === id)
  if (i >= 0) {
    hubs[i] = { ...hubs[i], ...patch }
    writeCache(user, hubs)
  }
}

/** Brand seed for a brand-new hub. Stacks born in the create modal get the
 *  nested rail; legacy imports (and duplicates, whose brand is copied from the
 *  source afterwards) keep the field absent so existing content renders split. */
function initialBrand(input: CreateHubInput): HubBrand {
  return input.layout === 'stack' && !input.legacyEventId ? { stack_items: 'nested' } : {}
}

function emptyHub(user: User | null, input: CreateHubInput): Hub {
  return {
    id: (typeof crypto !== 'undefined' && crypto.randomUUID) ? crypto.randomUUID() : generateId(),
    user_id: user?.id ?? 'anon',
    organization_id: input.organizationId,
    name: input.name,
    layout: input.layout,
    booth_enabled: input.boothEnabled,
    status: 'draft',
    archived_at: null,
    template: 'eval',
    content: { topics: [] },
    brand: initialBrand(input),
    page: {},
    legacy_event_id: input.legacyEventId ?? null,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  }
}

// ─── Owner CRUD ───────────────────────────────────────────────────────────────

export async function listOwnHubs(client: SupabaseClient | null, user: User | null): Promise<Hub[]> {
  if (!client || !user) return readCache(user)
  const { data, error } = await client
    .from('hubs')
    .select('*')
    .eq('user_id', user.id)
    .order('updated_at', { ascending: false })
  if (error) throw error
  const hubs = (data ?? []) as Hub[]
  writeCache(user, hubs)
  return hubs
}

/** Org-mates' hubs for the Team tab (RLS hubs_select_org grants the read). */
export async function listOrgHubs(
  client: SupabaseClient | null,
  user: User | null,
  organizationId: string | null,
): Promise<Hub[]> {
  if (!client || !user || !organizationId) return []
  const { data, error } = await client
    .from('hubs')
    .select('*')
    .eq('organization_id', organizationId)
    .neq('user_id', user.id)
    .is('archived_at', null)
    .order('updated_at', { ascending: false })
  if (error) return []
  return (data ?? []) as Hub[]
}

/** Hubs shared to me via collab (individual or org-wide broadcast). Booth
 *  hubs carry their content by reference, so the referenced stack hubs ride
 *  along in `stacks` (readable under hubs_select_org — sharer and recipient
 *  are org-mates by construction) for the preview to resolve. */
export async function listHubsSharedWithMe(
  client: SupabaseClient | null,
  user: User | null,
  organizationId?: string,
): Promise<{ rows: { hub: Hub; share: CollabShare }[]; stacks: Hub[] }> {
  if (!client || !user) return { rows: [], stacks: [] }
  let q = client
    .from('collab_shares')
    .select('*')
    .eq('target_kind', 'hub')
    .order('created_at', { ascending: false })
  q = organizationId
    ? q.or(`recipient_id.eq.${user.id},and(scope.eq.org,organization_id.eq.${organizationId})`)
    : q.eq('recipient_id', user.id)
  const { data, error } = await q
  if (error) return { rows: [], stacks: [] }
  const shares = ((data ?? []) as CollabShare[]).filter((s) => s.sharer_id !== user.id)
  const hubIds = Array.from(new Set(shares.map((s) => s.hub_id).filter(Boolean))) as string[]
  if (hubIds.length === 0) return { rows: [], stacks: [] }
  const { data: hubData, error: hubErr } = await client.from('hubs').select('*').in('id', hubIds)
  if (hubErr) return { rows: [], stacks: [] }
  const hubsBy = new Map(((hubData ?? []) as Hub[]).map((h) => [h.id, h]))
  const seen = new Set<string>()
  const rows: { hub: Hub; share: CollabShare }[] = []
  for (const share of shares) {
    if (!share.hub_id || seen.has(share.hub_id)) continue
    const hub = hubsBy.get(share.hub_id)
    if (!hub) continue
    seen.add(share.hub_id)
    rows.push({ hub, share })
  }
  const stackIds = new Set<string>()
  for (const { hub } of rows) {
    if (hub.layout !== 'booth') continue
    for (const b of hub.content?.buttons ?? []) {
      if (b.target === 'hub' && b.hub_id && !hubsBy.has(b.hub_id)) stackIds.add(b.hub_id)
    }
  }
  let stacks: Hub[] = []
  if (stackIds.size > 0) {
    const { data: stackData } = await client.from('hubs').select('*').in('id', Array.from(stackIds))
    stacks = ((stackData ?? []) as Hub[]).filter((h) => h.layout === 'stack')
  }
  return { rows, stacks }
}

export async function getHub(client: SupabaseClient | null, user: User | null, id: string): Promise<Hub | null> {
  if (!client || !user) return readCache(user).find((h) => h.id === id) ?? null
  const { data, error } = await client.from('hubs').select('*').eq('id', id).maybeSingle()
  if (error) return null
  return (data as Hub | null) ?? null
}

export interface CreateHubInput {
  name: string
  layout: HubLayout
  boothEnabled: boolean
  organizationId: string | null
  legacyEventId?: string | null
}

export async function createHub(
  client: SupabaseClient | null,
  user: User | null,
  input: CreateHubInput,
): Promise<Hub> {
  if (!client || !user) {
    const hub = emptyHub(user, input)
    upsertCache(user, hub)
    return hub
  }
  const { data, error } = await client
    .from('hubs')
    .insert({
      user_id: user.id,
      organization_id: input.organizationId,
      name: input.name,
      layout: input.layout,
      booth_enabled: input.boothEnabled,
      brand: initialBrand(input),
      legacy_event_id: input.legacyEventId ?? null,
    })
    .select('*')
    .single()
  if (error) throw error
  const hub = data as Hub
  upsertCache(user, hub)
  return hub
}

export type HubPatch = Partial<
  Pick<Hub, 'name' | 'content' | 'brand' | 'page' | 'template' | 'booth_enabled' | 'layout'>
>

export async function updateHub(
  client: SupabaseClient | null,
  user: User | null,
  id: string,
  patch: HubPatch,
): Promise<void> {
  const stamped = { ...patch, updated_at: new Date().toISOString() }
  if (!client || !user) {
    patchCache(user, id, stamped as Partial<Hub>)
    return
  }
  const { error } = await client.from('hubs').update(stamped).eq('id', id)
  if (error) throw error
  patchCache(user, id, stamped as Partial<Hub>)
}

export async function setHubStatus(
  client: SupabaseClient | null,
  user: User | null,
  id: string,
  status: HubStatus,
): Promise<void> {
  const patch = { status, updated_at: new Date().toISOString() }
  if (!client || !user) {
    patchCache(user, id, patch)
    return
  }
  const { error } = await client.from('hubs').update(patch).eq('id', id)
  if (error) throw error
  patchCache(user, id, patch)
}

export async function setHubArchived(
  client: SupabaseClient | null,
  user: User | null,
  id: string,
  archived: boolean,
): Promise<void> {
  const patch = { archived_at: archived ? new Date().toISOString() : null, updated_at: new Date().toISOString() }
  if (!client || !user) {
    patchCache(user, id, patch)
    return
  }
  const { error } = await client.from('hubs').update(patch).eq('id', id)
  if (error) throw error
  patchCache(user, id, patch)
}

export async function deleteHub(client: SupabaseClient | null, user: User | null, id: string): Promise<void> {
  if (client && user) {
    const { error } = await client.from('hubs').delete().eq('id', id)
    if (error) throw error
  }
  writeCache(user, readCache(user).filter((h) => h.id !== id))
}

/** Clone a hub (fresh topic/item ids) into the caller's hubs as a draft. */
export async function duplicateHub(
  client: SupabaseClient | null,
  user: User | null,
  source: Hub,
  name: string,
): Promise<Hub> {
  // Booth landing buttons come along; frozen share-only stacks never do.
  let buttons = source.content?.buttons?.map((b) => ({ ...b, id: generateId() }))
  // Duplicating someone else's booth ("Duplicate to mine"): its buttons point
  // at the sharer's stacks, which the new owner can't edit or put on their
  // Booth View — copy each referenced stack too and repoint the buttons, so
  // the duplicate is self-contained instead of full of "(deleted stack)".
  if (buttons && source.layout === 'booth' && user && source.user_id !== user.id) {
    const copies = new Map<string, string>()
    for (const b of buttons) {
      if (b.target !== 'hub' || !b.hub_id || copies.has(b.hub_id)) continue
      const stack = await getHub(client, user, b.hub_id)
      if (!stack || stack.layout !== 'stack') continue
      const copy = await duplicateHub(client, user, stack, stack.name)
      copies.set(b.hub_id, copy.id)
    }
    buttons = buttons.map((b) =>
      b.target === 'hub' && b.hub_id && copies.has(b.hub_id) ? { ...b, hub_id: copies.get(b.hub_id) } : b,
    )
  }
  const content: HubContent = {
    topics: (source.content?.topics ?? []).map((t) => ({
      ...t,
      id: generateId(),
      videos: (t.videos ?? []).map((v) => ({ ...v, id: generateId() })),
    })),
    ...(buttons ? { buttons } : {}),
  }
  const created = await createHub(client, user, {
    name,
    layout: source.layout,
    // booth_enabled is exclusive (one stack per user) — never inherited.
    boothEnabled: false,
    organizationId: source.organization_id,
  })
  await updateHub(client, user, created.id, {
    content,
    brand: source.brand ?? {},
    page: source.page ?? {},
    template: source.template,
  })
  return { ...created, content, brand: source.brand ?? {}, page: source.page ?? {}, template: source.template }
}

// ─── Library-asset rename propagation ────────────────────────────────────────

/** How a hub item is matched back to the library asset it was added from. */
export interface AssetRenameTarget {
  id: string
  url: string
}

/** True when a hub item embeds the given library asset. Stamped items match by
 *  library_asset_id; items added before stamping fall back to a URL match.
 *  Demo/external items never match — their titles aren't asset names. */
function itemUsesAsset(item: HubItem, asset: AssetRenameTarget): boolean {
  if (item.library_asset_id) return item.library_asset_id === asset.id
  if (item.source === 'demo' || item.source === 'external') return false
  return !!asset.url && item.url === asset.url
}

/**
 * Retitle every item in one hub that embeds the asset — topic items, Q&A
 * attachments and the Q&A resource row. Collection cards can carry a text
 * override on the item's title slot (resolveSlot lets it win over the item
 * title), so a stale override is rewritten too. Returns null when the hub
 * doesn't reference the asset (or already shows the new name).
 */
function renameAssetInHub(
  hub: Hub,
  asset: AssetRenameTarget,
  name: string,
): { content: HubContent; page: HubPage } | null {
  let changed = false
  const matchedIds: string[] = []
  const retitle = (v: HubItem): HubItem => {
    if (!itemUsesAsset(v, asset)) return v
    matchedIds.push(v.id)
    if (v.title === name) return v
    changed = true
    return { ...v, title: name }
  }
  const content: HubContent = {
    ...hub.content,
    topics: (hub.content?.topics ?? []).map((tp) => ({
      ...tp,
      videos: (tp.videos ?? []).map(retitle),
      ...(tp.qa ? { qa: tp.qa.map((e) => (e.item ? { ...e, item: retitle(e.item) } : e)) } : {}),
    })),
    ...(hub.content?.qaAssets ? { qaAssets: hub.content.qaAssets.map(retitle) } : {}),
  }
  let page: HubPage = hub.page ?? {}
  for (const id of matchedIds) {
    const key = `item.${id}.title`
    const o = page.overrides?.[key]
    if (o?.text !== undefined && o.text !== name) {
      page = { ...page, overrides: { ...page.overrides, [key]: { ...o, text: name } } }
      changed = true
    }
  }
  return changed ? { content, page } : null
}

/** One hub rewritten by propagateAssetRename — what changed, for list state. */
export interface AssetRenamePatch {
  id: string
  content: HubContent
  page: HubPage
}

/**
 * Propagate a library-asset rename into every hub of the caller that embeds
 * the asset, so stacks and collections keep showing the library name. Booth
 * stacks write through to the /hub config like editor saves do. Best-effort
 * per hub — one failing write doesn't stop the rest. Returns the persisted
 * patches so callers can sync any in-memory hub lists.
 */
export async function propagateAssetRename(
  client: SupabaseClient | null,
  user: User | null,
  asset: AssetRenameTarget,
  name: string,
  opts?: { excludeHubId?: string },
): Promise<AssetRenamePatch[]> {
  const trimmed = name.trim()
  if (!trimmed) return []
  let hubs: Hub[]
  try {
    hubs = await listOwnHubs(client, user)
  } catch {
    return []
  }
  const updated: AssetRenamePatch[] = []
  for (const hub of hubs) {
    if (hub.id === opts?.excludeHubId) continue
    const next = renameAssetInHub(hub, asset, trimmed)
    if (!next) continue
    try {
      await updateHub(client, user, hub.id, { content: next.content, page: next.page })
      updated.push({ id: hub.id, ...next })
      if (hub.layout === 'stack' && hub.booth_enabled) {
        await syncHubToBoothConfig(client, user, { ...hub, ...next })
      }
    } catch {
      // Skip this hub (offline row conflict, RLS…) and keep going.
    }
  }
  return updated
}

// ─── Legacy import (one-time, non-destructive) ────────────────────────────────

const UNIQUE_VIOLATION = '23505'

/**
 * Import the user's legacy stacks (DemoEvents from the user_configs blob) as
 * stack-layout hubs. READ-ONLY on user_configs — Booth View keeps working from
 * the original data. Idempotent via the (user_id, legacy_event_id) unique index;
 * empty events (the auto-created "Default") are skipped. Returns created hubs.
 */
export async function importLegacyStacks(
  client: SupabaseClient | null,
  user: User | null,
  config: AppConfig,
  existing: Hub[],
): Promise<Hub[]> {
  // An event already backed by a hub is never re-imported — that's both the
  // hub's original legacy event and the `hub-…` artifact syncHubToBoothConfig
  // writes for hub-born booth stacks.
  const known = new Set(existing.map((h) => toDemoEvent(h).id))
  const candidates = (config.events ?? []).filter(
    (e) => e.id && !known.has(e.id) && (e.topics?.length ?? 0) > 0,
  )
  if (candidates.length === 0) return []

  // booth_enabled is exclusive (hubs_one_booth_per_user) — only the event the
  // booth currently shows imports as the booth stack, and only when no
  // existing hub already holds the flag. At most one candidate can match.
  const boothTaken = existing.some((h) => h.booth_enabled)
  const created: Hub[] = []
  for (const event of candidates) {
    const input: CreateHubInput = {
      name: event.name || 'Untitled hub',
      layout: 'stack',
      boothEnabled:
        !boothTaken && event.id === config.activeEventId && (event.purpose ?? 'event') === 'event',
      organizationId: null,
      legacyEventId: event.id,
    }
    const content = {
      topics: (event.topics ?? []).map((t) => ({
        id: t.id,
        name: t.name,
        videos: (t.videos ?? []).map((v) => ({ ...v })),
      })),
    }
    if (!client || !user) {
      const hub = { ...emptyHub(user, input), content, status: (event.id === config.activeEventId ? 'live' : 'draft') as HubStatus }
      upsertCache(user, hub)
      created.push(hub)
      continue
    }
    const { data, error } = await client
      .from('hubs')
      .insert({
        user_id: user.id,
        name: input.name,
        layout: input.layout,
        booth_enabled: input.boothEnabled,
        status: event.id === config.activeEventId ? 'live' : 'draft',
        content,
        legacy_event_id: event.id,
      })
      .select('*')
      .single()
    if (error) {
      // Unique violation = a concurrent tab already imported this event — skip.
      if (error.code === UNIQUE_VIOLATION) continue
      throw error
    }
    const hub = data as Hub
    upsertCache(user, hub)
    created.push(hub)
  }
  return created
}

// ─── Engagement (views / leads, derived from the owner's hub shares) ─────────

export interface HubEngagement {
  views: number
  leads: number
  /** Most recent active external share link — analytics deep-link target. */
  shareId: string | null
}

/**
 * Aggregate opens + captured leads per hub from share_events, joined through
 * the owner's hub shares. RLS scopes both tables to the owner, so team rows
 * (other owners' hubs) get no engagement — the list omits views there.
 */
export async function getHubEngagement(
  client: SupabaseClient | null,
  user: User | null,
  hubIds: string[],
): Promise<Map<string, HubEngagement>> {
  const out = new Map<string, HubEngagement>()
  if (!client || !user || hubIds.length === 0) return out
  try {
    const { data: shareData } = await client
      .from('shares')
      .select('id, hub_id, status, created_at')
      .eq('user_id', user.id)
      .eq('target_kind', 'hub')
      .in('hub_id', hubIds)
      .order('created_at', { ascending: false })
    const shares = (shareData ?? []) as { id: string; hub_id: string; status: string }[]
    if (shares.length === 0) return out
    const hubByShare = new Map(shares.map((s) => [s.id, s.hub_id]))
    const activeShare = new Map<string, string>()
    for (const s of shares) {
      if (s.status === 'active' && !activeShare.has(s.hub_id)) activeShare.set(s.hub_id, s.id)
    }
    const { data: evtData } = await client
      .from('share_events')
      .select('share_id, session_id, email, event_type')
      .in('share_id', shares.map((s) => s.id))
    const sessions = new Map<string, Set<string>>()
    const leads = new Map<string, Set<string>>()
    for (const e of (evtData ?? []) as { share_id: string; session_id: string; email: string | null; event_type: string }[]) {
      const hubId = hubByShare.get(e.share_id)
      if (!hubId) continue
      if (!sessions.has(hubId)) sessions.set(hubId, new Set())
      if (!leads.has(hubId)) leads.set(hubId, new Set())
      if (e.event_type === 'open' || e.event_type === 'return' || e.event_type === 'step_view') {
        sessions.get(hubId)!.add(e.session_id)
      }
      if (e.email && (e.event_type === 'lead_capture' || e.event_type === 'open')) {
        leads.get(hubId)!.add(e.email.toLowerCase())
      }
    }
    for (const id of hubIds) {
      out.set(id, { views: sessions.get(id)?.size ?? 0, leads: leads.get(id)?.size ?? 0, shareId: activeShare.get(id) ?? null })
    }
  } catch {
    // engagement is decorative — degrade silently
  }
  return out
}

// ─── Booth write-through ─────────────────────────────────────────────────────

/**
 * Publish a hub to the booth player: upsert its DemoEvent into the user's
 * config blob and mark it active. This is the feature's ONLY writer to
 * user_configs — /hub, TopicSidebar and resolveEvent stay untouched. Imported
 * hubs (legacy_event_id) update their original event in place.
 */
export async function syncHubToBoothConfig(
  client: SupabaseClient | null,
  user: User | null,
  hub: Hub,
): Promise<AppConfig> {
  const event = toDemoEvent(hub)
  const config = await loadConfig(client, user)
  const events = [...(config.events ?? [])]
  const i = events.findIndex((e) => e.id === event.id)
  if (i >= 0) events[i] = { ...events[i], ...event }
  else events.push(event)
  const next: AppConfig = { ...config, events, activeEventId: event.id }
  await saveConfig(client, user, next)
  return next
}

/**
 * Flatten a booth hub into the offline config for the USB bundle: the landing
 * (brand / page overrides / buttons) plus every referenced stack's topics land
 * under config.booth, and the stacks are mirrored into config.events (first
 * one active) so the legacy /hub fallback and the admin page keep working off
 * the same file. Only the USB flow writes this — the live Booth View reads
 * booth hubs straight from the hubs table.
 */
export async function syncBoothHubToOfflineConfig(
  client: SupabaseClient | null,
  user: User | null,
  hub: Hub,
): Promise<AppConfig> {
  const config = await loadConfig(client, user)
  const events = [...(config.events ?? [])]
  const stacks: OfflineBoothConfig['stacks'] = {}
  let firstEventId: string | null = null
  const hubIds = Array.from(
    new Set(
      (hub.content?.buttons ?? [])
        .filter((b) => b.target === 'hub' && b.hub_id)
        .map((b) => b.hub_id!),
    ),
  )
  for (const id of hubIds) {
    const stack = await getHub(client, user, id)
    if (!stack || stack.layout !== 'stack' || stack.archived_at) continue
    const event = toDemoEvent(stack)
    stacks[id] = { name: stack.name, topics: event.topics }
    const i = events.findIndex((e) => e.id === event.id)
    if (i >= 0) events[i] = { ...events[i], ...event }
    else events.push(event)
    if (!firstEventId) firstEventId = event.id
  }
  const next: AppConfig = {
    ...config,
    events,
    activeEventId: firstEventId ?? config.activeEventId,
    booth: {
      name: hub.name,
      brand: hub.brand ?? {},
      page: hub.page ?? {},
      buttons: hub.content?.buttons ?? [],
      stacks,
    },
  }
  await saveConfig(client, user, next)
  return next
}

export interface BoothChangeResult {
  /** Hub ids whose booth_enabled was flipped off (the previously enabled stacks). */
  disabledIds: string[]
  /** The booth config after the write-through (enable) or fallback repoint (disable). */
  config: AppConfig
}

/**
 * Point the booth back at its default content after a hub is un-boothed.
 * Non-destructive for imported hubs — their original legacy event stays in the
 * config; only sync-created `hub-…` artifact events are removed.
 */
async function boothFallbackConfig(
  client: SupabaseClient | null,
  user: User | null,
  hub: Hub,
): Promise<AppConfig> {
  const derivedId = toDemoEvent(hub).id
  const config = await loadConfig(client, user)
  if (config.activeEventId !== derivedId) return config
  const events = hub.legacy_event_id
    ? [...(config.events ?? [])]
    : (config.events ?? []).filter((e) => e.id !== derivedId)
  let nextActive = events.find((e) => e.id !== derivedId)?.id
  if (!nextActive) {
    // Same empty starting point config-service seeds for a brand-new account.
    const fallback: DemoEvent = { id: generateId(), name: 'Default', topics: [] }
    events.push(fallback)
    nextActive = fallback.id
  }
  const next: AppConfig = { ...config, events, activeEventId: nextActive }
  await saveConfig(client, user, next)
  return next
}

/**
 * Exclusive booth switch — booth_enabled means "THE stack the booth shows".
 * Enabling clears the flag on every other hub of this user, sets it on `hub`
 * and writes the hub through to the booth config so /hub plays its content.
 * Disabling clears the flag and falls the booth back to its default content.
 * Cache-only without Supabase, like the rest of this file.
 */
export async function setBoothHub(
  client: SupabaseClient | null,
  user: User | null,
  hub: Hub,
  enabled: boolean,
): Promise<BoothChangeResult> {
  // Booth-layout hubs never touch user_configs — the internal Booth View reads
  // them live from the hubs table; the legacy config blob only ever mirrors
  // booth-enabled STACKS (and keeps serving the /hub fallback + USB bundle).
  const syncsConfig = hub.layout === 'stack'

  if (!enabled) {
    await updateHub(client, user, hub.id, { booth_enabled: false })
    const config = syncsConfig
      ? await boothFallbackConfig(client, user, hub)
      : await loadConfig(client, user)
    return { disabledIds: [], config }
  }

  const stamp = new Date().toISOString()
  const disabledIds: string[] = []
  if (client && user) {
    const { data, error } = await client
      .from('hubs')
      .update({ booth_enabled: false, updated_at: stamp })
      .eq('user_id', user.id)
      .eq('booth_enabled', true)
      .neq('id', hub.id)
      .select('id')
    if (error) throw error
    for (const row of (data ?? []) as { id: string }[]) disabledIds.push(row.id)
    const { error: setErr } = await client
      .from('hubs')
      .update({ booth_enabled: true, updated_at: stamp })
      .eq('id', hub.id)
    if (setErr) throw setErr
  }
  const hubs = readCache(user).map((h) => {
    if (h.id === hub.id) return { ...h, booth_enabled: true, updated_at: stamp }
    if (!h.booth_enabled) return h
    if (!client || !user) disabledIds.push(h.id)
    return { ...h, booth_enabled: false, updated_at: stamp }
  })
  writeCache(user, hubs)
  const config = syncsConfig
    ? await syncHubToBoothConfig(client, user, { ...hub, booth_enabled: true })
    : await loadConfig(client, user)
  return { disabledIds, config }
}

// ─── Booth share snapshots ───────────────────────────────────────────────────

/**
 * Freeze a hub for a public share. Non-booth hubs pass through toHubSnapshot
 * verbatim. Booth hubs additionally embed a frozen HubSnapshot of every Stack
 * hub their landing buttons reference (content.stacks, keyed by hub id) so the
 * anonymous /s page can play them without any further reads. Referenced hubs
 * that no longer resolve (deleted, or not readable by this user) are simply
 * omitted — the viewer drops their buttons.
 */
export async function buildBoothShareSnapshot(
  client: SupabaseClient | null,
  user: User | null,
  hub: Hub,
): Promise<HubSnapshot> {
  const snapshot = toHubSnapshot(hub)
  if (hub.layout !== 'booth') return snapshot
  const hubIds = Array.from(
    new Set(
      (hub.content?.buttons ?? [])
        .filter((b) => b.target === 'hub' && b.hub_id)
        .map((b) => b.hub_id!),
    ),
  )
  const stacks: Record<string, HubSnapshot> = {}
  for (const id of hubIds) {
    const stack = await getHub(client, user, id)
    if (stack && stack.layout === 'stack' && !stack.archived_at) stacks[id] = toHubSnapshot(stack)
  }
  return { ...snapshot, content: { ...snapshot.content, stacks } }
}
