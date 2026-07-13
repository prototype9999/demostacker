import type { SupabaseClient, User } from '@supabase/supabase-js'
import type { AssetKind, DemoListItem, LibraryAsset } from './types'

// Org Library: admin-curated folders of org-wide content with a certification
// workflow (tables in 20260713000001_org_library.sql, stats RPC in
// 20260713000002_org_library_stats.sql). Mirrors the graceful-degradation
// null-guard style of collab-service.ts — reads resolve to safe empties,
// user-triggered writes surface errors so the UI can show them.
//
// Items are frozen snapshots (collab_shares.asset_snapshot precedent): org
// members render cards straight from `snapshot`, never from the owner-only
// library_assets/demos rows. State transitions (certify/reject/list/move) go
// through the org_library_review SECURITY DEFINER RPC — direct UPDATE on
// org_library_items is revoked for everyone.

export type OrgItemStatus = 'pending' | 'listed' | 'certified' | 'rejected'

export interface OrgFolder {
  id: string
  organization_id: string
  name: string
  description: string | null
  position: number
  created_by: string | null
  created_at: string
  updated_at: string
}

/** Frozen display metadata for an org item (see migration for the shape). */
export interface OrgItemSnapshot {
  type: AssetKind | 'demo'
  name: string
  /** Assets: public media-bucket URL. */
  url?: string
  thumb_url?: string | null
  duration?: number | null
  size_bytes?: number | null
  description?: string | null
  tags?: string[]
  /** Demos: opens shareUrl(token) → /d/?token=… like hub demo items. */
  share_token?: string
}

export interface OrgLibraryItem {
  id: string
  organization_id: string
  folder_id: string | null
  asset_id: string | null
  demo_id: string | null
  status: OrgItemStatus
  snapshot: OrgItemSnapshot
  note: string | null
  review_note: string | null
  submitted_by: string
  submitter_name: string | null
  submitter_title: string | null
  reviewed_by: string | null
  reviewed_at: string | null
  certified_at: string | null
  created_at: string
  updated_at: string
}

/** Per-item aggregates from the org_library_stats() RPC (definer, org-scoped). */
export interface OrgItemStats {
  itemId: string
  ratingAvg: number | null
  ratingCount: number
  ratingAvgQ: number | null
  ratingCountQ: number
  /** The caller's own rating (fills the star input). */
  myRating: number | null
  /** Distinct org hubs containing the item ("In N hubs"). */
  hubCount: number
  /** Avg viewer completion 0–100 (null = no engagement data yet). */
  completionPct: number | null
  completionPctQ: number | null
}

// ─── Reads (null-safe, degrade to empties) ───────────────────────────────────

export async function listOrgFolders(
  client: SupabaseClient | null,
  organizationId: string | undefined,
): Promise<OrgFolder[]> {
  if (!client || !organizationId) return []
  try {
    const { data, error } = await client
      .from('org_folders')
      .select('*')
      .eq('organization_id', organizationId)
      .order('position')
      .order('name')
    if (error) return []
    return (data ?? []) as OrgFolder[]
  } catch {
    return []
  }
}

/** All org items visible to the caller — RLS keeps pending/rejected rows to
 *  the submitter and org admins, so no status filter is needed here. */
export async function listOrgLibraryItems(
  client: SupabaseClient | null,
  organizationId: string | undefined,
): Promise<OrgLibraryItem[]> {
  if (!client || !organizationId) return []
  try {
    const { data, error } = await client
      .from('org_library_items')
      .select('*')
      .eq('organization_id', organizationId)
      .order('created_at', { ascending: false })
    if (error) return []
    return (data ?? []) as OrgLibraryItem[]
  } catch {
    return []
  }
}

export async function getOrgLibraryStats(
  client: SupabaseClient | null,
): Promise<Map<string, OrgItemStats>> {
  const map = new Map<string, OrgItemStats>()
  if (!client) return map
  try {
    const { data, error } = await client.rpc('org_library_stats')
    if (error) return map
    for (const row of (data ?? []) as Record<string, unknown>[]) {
      const r = row as {
        item_id: string
        rating_avg: number | string | null
        rating_count: number
        rating_avg_q: number | string | null
        rating_count_q: number
        my_rating: number | null
        hub_count: number
        completion_pct: number | string | null
        completion_pct_q: number | string | null
      }
      // numeric columns arrive as strings through PostgREST — normalize.
      const num = (v: number | string | null) => (v == null ? null : Number(v))
      map.set(r.item_id, {
        itemId: r.item_id,
        ratingAvg: num(r.rating_avg),
        ratingCount: r.rating_count ?? 0,
        ratingAvgQ: num(r.rating_avg_q),
        ratingCountQ: r.rating_count_q ?? 0,
        myRating: r.my_rating ?? null,
        hubCount: r.hub_count ?? 0,
        completionPct: num(r.completion_pct),
        completionPctQ: num(r.completion_pct_q),
      })
    }
    return map
  } catch {
    return map
  }
}

// ─── Snapshots ───────────────────────────────────────────────────────────────

export function assetSnapshot(asset: LibraryAsset): OrgItemSnapshot {
  return {
    type: asset.kind,
    name: asset.name,
    url: asset.url,
    thumb_url: asset.thumb_url ?? null,
    duration: asset.duration ?? null,
    size_bytes: asset.size_bytes ?? null,
    description: asset.description ?? null,
    tags: asset.tags ?? [],
  }
}

export function demoSnapshot(demo: DemoListItem): OrgItemSnapshot {
  return {
    type: 'demo',
    name: demo.title,
    share_token: demo.share_token,
    thumb_url: demo.cover ?? null,
    description: demo.description ?? null,
  }
}

// ─── Writes (throw so the UI surfaces errors) ────────────────────────────────

export interface SubmitItemInput {
  organizationId: string
  /** Exactly one of asset / demo. */
  asset?: LibraryAsset
  demo?: DemoListItem
  /** Suggested folder (pending) or target folder (admin add). */
  folderId?: string | null
  note?: string
  submitterName?: string | null
  submitterTitle?: string | null
  /** A previously REJECTED row for the same source item — cleared before the
   *  insert so resubmission doesn't trip the one-row-per-source unique index
   *  (RLS lets submitters delete their own pending/rejected rows). */
  replaceItemId?: string
}

/** True for the Postgres unique-violation the one-row-per-source indexes raise
 *  (org_items_asset_uniq / org_items_demo_uniq) — e.g. a double-submit race.
 *  Lets the UI show a friendly message instead of the raw constraint error. */
export function isDuplicateOrgItem(err: unknown): boolean {
  return !!err && typeof err === 'object' && (err as { code?: string }).code === '23505'
}

/** Clear the old rejected row ahead of a resubmission (no-op without an id). */
async function clearReplacedItem(client: SupabaseClient, replaceItemId?: string): Promise<void> {
  if (!replaceItemId) return
  const { error } = await client.from('org_library_items').delete().eq('id', replaceItemId)
  if (error) throw error
}

function itemRow(user: User, input: SubmitItemInput, status: 'pending' | 'listed') {
  if (!input.asset === !input.demo) throw new Error('Pick a demo or an asset')
  return {
    organization_id: input.organizationId,
    folder_id: input.folderId ?? null,
    asset_id: input.asset?.id ?? null,
    demo_id: input.demo?.id ?? null,
    status,
    snapshot: input.asset ? assetSnapshot(input.asset) : demoSnapshot(input.demo!),
    note: input.note?.trim() || null,
    submitted_by: user.id,
    submitter_name: input.submitterName ?? null,
    submitter_title: input.submitterTitle ?? null,
  }
}

/**
 * Creator path: submit an owned asset / published demo into the certification
 * queue, then ping the org admins via the notify-org-library edge function.
 * The row is the source of truth; a failed notify keeps the submission.
 */
export async function submitForCertification(
  client: SupabaseClient,
  user: User,
  input: SubmitItemInput,
): Promise<{ item: OrgLibraryItem; notified: boolean }> {
  await clearReplacedItem(client, input.replaceItemId)
  const { data, error } = await client
    .from('org_library_items')
    .insert(itemRow(user, input, 'pending'))
    .select('*')
    .single()
  if (error) throw error
  const item = data as OrgLibraryItem

  let notified = false
  try {
    const { error: fnError } = await client.functions.invoke('notify-org-library', {
      body: { type: 'cert_submitted', itemId: item.id },
    })
    notified = !fnError
  } catch {
    notified = false
  }
  return { item, notified }
}

/**
 * Admin path ("Add content"): list an OWN item directly into a folder —
 * optionally certifying it in the same action via the review RPC. RLS limits
 * direct adds to content the admin owns; other people's content arrives
 * through the submission queue.
 */
export async function adminAddItem(
  client: SupabaseClient,
  user: User,
  input: SubmitItemInput,
  certify: boolean,
): Promise<OrgLibraryItem> {
  await clearReplacedItem(client, input.replaceItemId)
  const { data, error } = await client
    .from('org_library_items')
    .insert(itemRow(user, input, 'listed'))
    .select('*')
    .single()
  if (error) throw error
  let item = data as OrgLibraryItem
  if (certify) item = await reviewItem(client, item.id, 'certify', input.folderId ?? null)
  return item
}

export type ReviewAction = 'certify' | 'reject' | 'list' | 'move'

/**
 * Admin state transition via the org_library_review RPC. Certify/reject also
 * notify the submitter (best-effort). Returns the refreshed row.
 */
export async function reviewItem(
  client: SupabaseClient,
  itemId: string,
  action: ReviewAction,
  folderId?: string | null,
  note?: string,
): Promise<OrgLibraryItem> {
  const { error } = await client.rpc('org_library_review', {
    p_item: itemId,
    p_action: action,
    p_folder: folderId ?? null,
    p_note: note?.trim() || null,
  })
  if (error) throw error

  if (action === 'certify' || action === 'reject') {
    try {
      await client.functions.invoke('notify-org-library', {
        body: { type: 'cert_reviewed', itemId },
      })
    } catch {
      /* notification is best-effort */
    }
  }

  const { data, error: readError } = await client
    .from('org_library_items')
    .select('*')
    .eq('id', itemId)
    .single()
  if (readError) throw readError
  return data as OrgLibraryItem
}

/** Submitter withdraws a still-pending submission (RLS enforces both). */
export async function withdrawSubmission(client: SupabaseClient, itemId: string): Promise<void> {
  const { error } = await client.from('org_library_items').delete().eq('id', itemId)
  if (error) throw error
}

/** Admin removes an item from the org library entirely. */
export async function removeOrgItem(client: SupabaseClient, itemId: string): Promise<void> {
  const { error } = await client.from('org_library_items').delete().eq('id', itemId)
  if (error) throw error
}

/** Upsert the caller's 1–5★ rating. Self-rating is rejected by RLS. */
export async function rateItem(
  client: SupabaseClient,
  user: User,
  itemId: string,
  organizationId: string,
  stars: number,
): Promise<void> {
  const { error } = await client.from('org_item_ratings').upsert(
    {
      item_id: itemId,
      user_id: user.id,
      organization_id: organizationId,
      stars,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'item_id,user_id' },
  )
  if (error) throw error
}

// ─── Folder management (admin-only via RLS) ──────────────────────────────────

export async function createFolder(
  client: SupabaseClient,
  user: User,
  input: { organizationId: string; name: string; description?: string },
): Promise<OrgFolder> {
  const { data, error } = await client
    .from('org_folders')
    .insert({
      organization_id: input.organizationId,
      name: input.name.trim(),
      description: input.description?.trim() || null,
      created_by: user.id,
    })
    .select('*')
    .single()
  if (error) throw error
  return data as OrgFolder
}

export async function updateFolder(
  client: SupabaseClient,
  folderId: string,
  patch: { name?: string; description?: string | null },
): Promise<void> {
  const { error } = await client
    .from('org_folders')
    .update({
      ...(patch.name !== undefined ? { name: patch.name.trim() } : {}),
      ...(patch.description !== undefined
        ? { description: patch.description?.trim() || null }
        : {}),
      updated_at: new Date().toISOString(),
    })
    .eq('id', folderId)
  if (error) throw error
}

/** Delete a folder. Items keep existing (folder_id nulls via FK); the UI only
 *  offers deletion for empty folders to avoid stranding content invisibly. */
export async function deleteFolder(client: SupabaseClient, folderId: string): Promise<void> {
  const { error } = await client.from('org_folders').delete().eq('id', folderId)
  if (error) throw error
}

/** Creator asks the admins for a new folder — notification only in v1. */
export async function requestFolder(
  client: SupabaseClient,
  input: { name: string; reason?: string },
): Promise<void> {
  const { error } = await client.functions.invoke('notify-org-library', {
    body: { type: 'folder_request', folderName: input.name.trim(), reason: input.reason?.trim() || null },
  })
  if (error) throw error
}
