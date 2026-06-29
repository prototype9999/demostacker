import type { SupabaseClient } from '@supabase/supabase-js'
import type { SandboxScreen, LinkMap, Edits } from './sandbox-types'

// CRUD for Sandbox Mode screens, the per-demo linkmap, and viewer events. Follows
// the null-guard / graceful style of demo-service.ts. Public reads (the player) use
// the anon client and rely on the `*_public_read` RLS for published demos.

interface ScreenRow {
  id: string
  demo_id: string
  label: string | null
  html_url: string
  position: number
  base_url: string | null
  edits: Edits | null
  captured_at: string | null
  created_at: string | null
}

function mapScreen(row: ScreenRow): SandboxScreen {
  return {
    id: row.id,
    demo_id: row.demo_id,
    label: row.label ?? 'Screen',
    html_url: row.html_url,
    position: row.position,
    base_url: row.base_url ?? undefined,
    edits: row.edits && typeof row.edits === 'object' ? row.edits : {},
    captured_at: row.captured_at ?? undefined,
    created_at: row.created_at ?? undefined,
  }
}

/** Ordered screens for a demo (owner read, or anon read when the demo is published). */
export async function getSandboxScreens(
  client: SupabaseClient,
  demoId: string,
): Promise<SandboxScreen[]> {
  const { data, error } = await client
    .from('sandbox_screens')
    .select('*')
    .eq('demo_id', demoId)
    .order('position', { ascending: true })
  if (error || !data) return []
  return (data as ScreenRow[]).map(mapScreen)
}

/** The demo's click→screen linkmap (empty object when none saved yet). */
export async function getSandboxLinkmap(
  client: SupabaseClient,
  demoId: string,
): Promise<LinkMap> {
  const { data, error } = await client
    .from('sandbox_linkmaps')
    .select('map')
    .eq('demo_id', demoId)
    .maybeSingle()
  if (error || !data) return {}
  const map = (data as { map?: LinkMap }).map
  return map && typeof map === 'object' ? map : {}
}

/** Persist a screen's label / position / text edits. */
export async function updateSandboxScreen(
  client: SupabaseClient,
  screenId: string,
  patch: Partial<Pick<SandboxScreen, 'label' | 'position' | 'edits'>>,
): Promise<void> {
  const { error } = await client.from('sandbox_screens').update(patch).eq('id', screenId)
  if (error) throw error
}

/** Re-number screens to match array order (used after reorder/delete in the editor). */
export async function reorderSandboxScreens(
  client: SupabaseClient,
  screens: SandboxScreen[],
): Promise<void> {
  for (let i = 0; i < screens.length; i++) {
    if (screens[i].position !== i) {
      await updateSandboxScreen(client, screens[i].id, { position: i })
    }
  }
}

/** Delete a screen (its HTML in Storage is cleaned up with the demo). */
export async function deleteSandboxScreen(
  client: SupabaseClient,
  screenId: string,
): Promise<void> {
  const { error } = await client.from('sandbox_screens').delete().eq('id', screenId)
  if (error) throw error
}

/** Upsert the demo's linkmap (one row per demo, keyed by demo_id). */
export async function saveSandboxLinkmap(
  client: SupabaseClient,
  demoId: string,
  map: LinkMap,
): Promise<void> {
  const { error } = await client
    .from('sandbox_linkmaps')
    .upsert(
      { demo_id: demoId, map, updated_at: new Date().toISOString() },
      { onConflict: 'demo_id' },
    )
  if (error) throw error
}

/**
 * Fetch a PUBLISHED sandbox demo's screens + linkmap by share token, for the public
 * player. Resolves the token to a demo id first (RLS exposes only published demos),
 * then reads screens + linkmap (their `*_public_read` policies allow anon access).
 */
export async function getSandboxByToken(
  client: SupabaseClient,
  token: string,
): Promise<{ demoId: string; screens: SandboxScreen[]; linkmap: LinkMap } | null> {
  const { data, error } = await client
    .from('demos')
    .select('id')
    .eq('share_token', token)
    .eq('status', 'published')
    .maybeSingle()
  if (error || !data) return null
  const demoId = (data as { id: string }).id
  const [screens, linkmap] = await Promise.all([
    getSandboxScreens(client, demoId),
    getSandboxLinkmap(client, demoId),
  ])
  return { demoId, screens, linkmap }
}

/**
 * Record a viewer interaction (best-effort; never throws into the player). Anon
 * insert is permitted by RLS only for published demos.
 */
export async function logSandboxEvent(
  client: SupabaseClient,
  evt: { demoId: string; screenId?: string | null; sessionId?: string | null; selector?: string | null },
): Promise<void> {
  try {
    await client.from('sandbox_events').insert({
      demo_id: evt.demoId,
      screen_id: evt.screenId ?? null,
      session_id: evt.sessionId ?? null,
      selector: evt.selector ?? null,
    })
  } catch {
    /* analytics are best-effort */
  }
}
