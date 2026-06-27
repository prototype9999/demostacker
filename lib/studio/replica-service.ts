import type { SupabaseClient } from '@supabase/supabase-js'
import type { ReplicaScreen, ReplicaLinkmap, ReplicaVariable } from './types'

// CRUD for Replica Mode screens + link maps. Screens are normally created by the
// browser extension (Phase 3) via the /api/replica/screens endpoint; the editor
// reads them here and persists post-capture edits. Follows the null-guarded,
// graceful-degradation style of demo-service.ts.

interface ScreenRow {
  id: string
  demo_id: string
  label: string | null
  html: string | null
  html_url: string | null
  position: number
  base_url: string | null
  captured_at: string
  edits: Record<string, unknown> | null
}

function mapScreen(row: ScreenRow): ReplicaScreen {
  return {
    id: row.id,
    demo_id: row.demo_id,
    label: row.label ?? 'Screen',
    html: row.html ?? '',
    html_url: row.html_url ?? null,
    position: row.position,
    base_url: row.base_url,
    captured_at: row.captured_at,
    edits: row.edits ?? {},
  }
}

/**
 * Resolve a screen's HTML. Large captures store the HTML as an object in the
 * public `media` bucket (so they're not bounded by the DB row / Edge Function
 * limits); small/legacy captures keep it inline. Returns the inline html when
 * present, otherwise fetches it from the public Storage URL.
 */
export async function loadScreenHtml(screen: ReplicaScreen): Promise<string> {
  if (screen.html) return screen.html
  if (!screen.html_url) return ''
  try {
    const res = await fetch(screen.html_url)
    if (!res.ok) return ''
    // Captures are stored gzipped (.html.gz) so heavy apps fit under the storage
    // size limit; inflate them here. Legacy uncompressed .html objects read as-is.
    if (screen.html_url.endsWith('.gz') && res.body) {
      const stream = res.body.pipeThrough(new DecompressionStream('gzip'))
      return await new Response(stream).text()
    }
    return await res.text()
  } catch {
    return ''
  }
}

/** List a demo's captured screens in display order. */
export async function listScreens(client: SupabaseClient, demoId: string): Promise<ReplicaScreen[]> {
  const { data, error } = await client
    .from('replica_screens')
    .select('*')
    .eq('demo_id', demoId)
    .order('position', { ascending: true })
  if (error) return []
  return (data as ScreenRow[]).map(mapScreen)
}

/** Persist edits (content/guide/mask) for a single screen. */
export async function saveScreenEdits(
  client: SupabaseClient,
  screenId: string,
  edits: Record<string, unknown>,
): Promise<void> {
  const { error } = await client.from('replica_screens').update({ edits }).eq('id', screenId)
  if (error) throw error
}

/** Update a screen's label. */
export async function renameScreen(client: SupabaseClient, screenId: string, label: string): Promise<void> {
  const { error } = await client.from('replica_screens').update({ label }).eq('id', screenId)
  if (error) throw error
}

export async function deleteScreen(client: SupabaseClient, screenId: string): Promise<void> {
  const { error } = await client.from('replica_screens').delete().eq('id', screenId)
  if (error) throw error
}

/** Read the demo's link map + Personalize variables (defaults when none exist yet). */
export async function getLinkmap(client: SupabaseClient, demoId: string): Promise<ReplicaLinkmap> {
  const { data } = await client.from('replica_linkmaps').select('*').eq('demo_id', demoId).single()
  const row = data as { map?: ReplicaLinkmap['map']; variables?: ReplicaVariable[] } | null
  return {
    demo_id: demoId,
    map: row?.map ?? {},
    variables: Array.isArray(row?.variables) ? row!.variables : [],
  }
}

/** Upsert the demo's link map + variables (one row per demo). */
export async function saveLinkmap(
  client: SupabaseClient,
  demoId: string,
  patch: Partial<Pick<ReplicaLinkmap, 'map' | 'variables'>>,
): Promise<void> {
  const { error } = await client
    .from('replica_linkmaps')
    .upsert(
      { demo_id: demoId, ...patch, updated_at: new Date().toISOString() },
      { onConflict: 'demo_id' },
    )
  if (error) throw error
}
