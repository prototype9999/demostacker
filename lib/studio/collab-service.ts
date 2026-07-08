import type { SupabaseClient, User } from '@supabase/supabase-js'
import type { AppConfig, DemoEvent } from '@/lib/types'
import { loadConfig, saveConfig } from '@/lib/config-service'
import { createDemo, getDemo, replaceSteps } from './demo-service'
import { createLibraryAssetFromBlob } from './asset-service'
import type { Demo, LibraryAsset } from './types'

// Internal collaboration: share Demos / Stacks / Brand templates with colleagues
// in the same organization. Mirrors the graceful-degradation null-guard style of
// demo-service.ts / share-service.ts — reads resolve to safe empties, while
// user-triggered writes surface errors so the UI can show them.

export type CollabTargetKind = 'demo' | 'stack' | 'brand' | 'hub' | 'library_asset'

export interface OrgMember {
  id: string
  full_name: string | null
  email: string
}

export interface CollabShare {
  id: string
  organization_id: string
  sharer_id: string
  recipient_id: string | null
  target_kind: CollabTargetKind
  demo_id: string | null
  stack_snapshot: DemoEvent | null
  brand_profile_id: string | null
  /** Content Hub target (live ref — RLS lets the recipient read the hub row). */
  hub_id?: string | null
  /** Stored access level for hub shares ('view' | 'edit'). */
  role?: 'view' | 'edit'
  /** Frozen LibraryAsset (library_asset target) — like stacks, no live ref. */
  asset_snapshot?: LibraryAsset | null
  title: string
  message: string | null
  /** 'user' = individual share (recipient_id set); 'org' = org-wide broadcast. */
  scope?: 'user' | 'org'
  created_at: string
}

// ─── Colleague directory ─────────────────────────────────────────────────────

/**
 * Search org-mates by name or email via the search_org_members RPC — the only
 * path that can read other profiles (direct profile reads are own-row only).
 * Returns [] offline or on error so the autocomplete degrades quietly.
 */
export async function searchOrgMembers(
  client: SupabaseClient | null,
  query: string,
): Promise<OrgMember[]> {
  if (!client) return []
  try {
    const { data, error } = await client.rpc('search_org_members', { query })
    if (error) return []
    return (data ?? []) as OrgMember[]
  } catch {
    return []
  }
}

// ─── Create a share (fan-out + notify) ───────────────────────────────────────

export interface CreateCollabInput {
  organizationId: string
  recipientIds: string[]
  targetKind: CollabTargetKind
  title: string
  message?: string
  /** Required when targetKind === 'demo'. */
  demoId?: string
  /** Required when targetKind === 'stack' — the DemoEvent to snapshot. */
  stack?: DemoEvent
  /** Required when targetKind === 'brand'. */
  brandProfileId?: string
  /** Required when targetKind === 'hub'. */
  hubId?: string
  /** Access level stored on hub shares (default 'view'). */
  role?: 'view' | 'edit'
  /** Required when targetKind === 'library_asset' — the LibraryAsset to snapshot. */
  asset?: LibraryAsset
}

/**
 * Insert one collab_shares row per recipient, then invoke the notify-colleague
 * edge function to write the cross-user notifications (and conditionally email).
 * The share rows are the source of truth; if the notify invoke fails we keep them
 * and let the caller surface a soft warning rather than losing the share.
 */
export async function createCollabShare(
  client: SupabaseClient,
  user: User,
  input: CreateCollabInput,
): Promise<{ shareIds: string[]; notified: boolean }> {
  const recipients = Array.from(new Set(input.recipientIds)).filter((id) => id && id !== user.id)
  if (recipients.length === 0) throw new Error('Select at least one colleague')

  const base: Record<string, unknown> = {
    organization_id: input.organizationId,
    sharer_id: user.id,
    target_kind: input.targetKind,
    title: input.title || 'Untitled',
    message: input.message?.trim() || null,
  }
  if (input.targetKind === 'demo') base.demo_id = input.demoId
  else if (input.targetKind === 'stack') base.stack_snapshot = input.stack
  else if (input.targetKind === 'hub') {
    base.hub_id = input.hubId
    base.role = input.role ?? 'view'
  } else if (input.targetKind === 'library_asset') base.asset_snapshot = input.asset
  else base.brand_profile_id = input.brandProfileId

  const rows = recipients.map((recipient_id) => ({ ...base, recipient_id }))
  const { data, error } = await client.from('collab_shares').insert(rows).select('id')
  if (error) throw error
  const shareIds = (data ?? []).map((r) => (r as { id: string }).id)

  let notified = false
  try {
    const { error: fnError } = await client.functions.invoke('notify-colleague', {
      body: { collabShareIds: shareIds },
    })
    notified = !fnError
  } catch {
    notified = false
  }
  return { shareIds, notified }
}

// ─── Org-wide share ("Everyone at <company>") ────────────────────────────────
// A single broadcast row (recipient_id null, scope 'org') makes a demo visible to
// the whole org WITHOUT notifying anyone — no notify-colleague invoke here.

/** The org-wide broadcast row for a demo, if one exists (else null). */
export async function getDemoOrgShare(
  client: SupabaseClient | null,
  demoId: string,
): Promise<CollabShare | null> {
  if (!client) return null
  const { data, error } = await client
    .from('collab_shares')
    .select('*')
    .eq('demo_id', demoId)
    .eq('target_kind', 'demo')
    .eq('scope', 'org')
    .maybeSingle()
  if (error) return null
  return (data as CollabShare | null) ?? null
}

/** Make a demo visible to everyone in the org (silent — no notifications). Idempotent. */
export async function shareDemoOrgWide(
  client: SupabaseClient,
  user: User,
  input: { organizationId: string; demoId: string; title: string },
): Promise<string> {
  // Idempotent: one broadcast row per demo (enforced by collab_org_demo_uniq).
  const existing = await getDemoOrgShare(client, input.demoId)
  if (existing) return existing.id
  const { data, error } = await client
    .from('collab_shares')
    .insert({
      organization_id: input.organizationId,
      sharer_id: user.id,
      recipient_id: null,
      target_kind: 'demo',
      demo_id: input.demoId,
      title: input.title || 'Untitled',
      scope: 'org',
    })
    .select('id')
    .single()
  if (error) throw error
  return (data as { id: string }).id
}

/** Remove the org-wide visibility of a demo. */
export async function unshareDemoOrgWide(client: SupabaseClient, demoId: string): Promise<void> {
  const { error } = await client
    .from('collab_shares')
    .delete()
    .eq('demo_id', demoId)
    .eq('target_kind', 'demo')
    .eq('scope', 'org')
  if (error) throw error
}

// ─── Inbound / outbound lists (for the "Shared with me" views) ────────────────

export async function listSharedWithMe(
  client: SupabaseClient | null,
  user: User | null,
  kind?: CollabTargetKind | CollabTargetKind[],
  organizationId?: string,
): Promise<CollabShare[]> {
  if (!client || !user) return []
  let q = client.from('collab_shares').select('*').order('created_at', { ascending: false })
  // Include both individual shares to me and org-wide broadcasts in my org.
  q = organizationId
    ? q.or(`recipient_id.eq.${user.id},and(scope.eq.org,organization_id.eq.${organizationId})`)
    : q.eq('recipient_id', user.id)
  if (Array.isArray(kind)) q = q.in('target_kind', kind)
  else if (kind) q = q.eq('target_kind', kind)
  const { data, error } = await q
  if (error) return []
  let rows = (data ?? []) as CollabShare[]
  // My own org-wide demos already live under "My Demos" — don't echo them here.
  rows = rows.filter((r) => r.sharer_id !== user.id)
  // A target could be both org-wide and shared to me individually — keep one card.
  const seen = new Set<string>()
  rows = rows.filter((r) => {
    const key = r.demo_id ?? r.hub_id ?? r.asset_snapshot?.id ?? r.id
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
  return rows
}

export async function listSharedByMe(
  client: SupabaseClient | null,
  user: User | null,
): Promise<CollabShare[]> {
  if (!client || !user) return []
  const { data, error } = await client
    .from('collab_shares')
    .select('*')
    .eq('sharer_id', user.id)
    .order('created_at', { ascending: false })
  if (error) return []
  return (data ?? []) as CollabShare[]
}

// ─── Recipient actions ───────────────────────────────────────────────────────

function generateEventId(): string {
  return Math.random().toString(36).slice(2, 10)
}

/**
 * Add a shared stack to the recipient's own stacks: clone the snapshot with fresh
 * ids and persist via the existing config layer (Supabase + localStorage). Returns
 * the cloned event so the UI can reference/activate it.
 */
export async function addStackToMyStacks(
  client: SupabaseClient | null,
  user: User | null,
  snapshot: DemoEvent,
): Promise<DemoEvent> {
  const config: AppConfig = await loadConfig(client, user)
  const clone: DemoEvent = {
    ...snapshot,
    id: generateEventId(),
    topics: (snapshot.topics ?? []).map((t) => ({
      ...t,
      id: generateEventId(),
      videos: (t.videos ?? []).map((v) => ({ ...v, id: generateEventId() })),
    })),
  }
  const next: AppConfig = { ...config, events: [...config.events, clone] }
  await saveConfig(client, user, next)
  return clone
}

/**
 * Create an editable copy of a shared demo owned by the recipient. The source is
 * readable thanks to the demos_select_collab RLS policy; steps are re-inserted
 * with fresh ids under the new demo.
 */
export async function copySharedDemo(
  client: SupabaseClient,
  user: User,
  demoId: string,
  copyLabel = 'copy',
): Promise<Demo> {
  const source = await getDemo(client, demoId)
  if (!source) throw new Error('Shared demo is no longer available')

  const copy = await createDemo(client, user, `${source.title} (${copyLabel})`)
  const steps = source.steps.map((s) => ({ ...s, id: crypto.randomUUID() }))
  if (steps.length > 0) await replaceSteps(client, copy.id, steps)
  return copy
}

/**
 * Save a shared asset into the recipient's own Library. The snapshot's public
 * media URL is re-fetched and re-uploaded so the copy survives the sharer later
 * deleting the original (and video covers regenerate for free).
 */
export async function copySharedAsset(
  client: SupabaseClient,
  user: User,
  snapshot: LibraryAsset,
): Promise<LibraryAsset> {
  const res = await fetch(snapshot.url)
  if (!res.ok) throw new Error('Shared asset is no longer available')
  const blob = await res.blob()
  return createLibraryAssetFromBlob(client, user, blob, {
    name: snapshot.name,
    kind: snapshot.kind,
    tags: snapshot.tags,
    description: snapshot.description ?? undefined,
  })
}
