// Workspace demo themes: org-owned, reusable color sets (see the demo_themes
// migration). Applying a theme SNAPSHOTS its colors into demos.style — players
// and share pages never read this table, so deleting a theme never changes a
// demo's look (style.themeId is a soft pointer used only for the Current badge).

import type { SupabaseClient } from '@supabase/supabase-js'
import type { DemoStyle } from './types'

/** The color set a theme carries; every field optional (absent = app default). */
export interface DemoThemeColors {
  /** Hotspot / accent color. */
  color?: string
  beaconStyle?: 'pulse' | 'solid' | 'outline'
  /** Callout-card / text-modal card background. */
  cardBg?: string
  buttonBg?: string
  buttonText?: string
}

export interface DemoTheme {
  id: string
  organization_id: string
  name: string
  colors: DemoThemeColors
  is_default: boolean
  created_at: string
  updated_at: string
}

export async function listThemes(client: SupabaseClient, orgId: string): Promise<DemoTheme[]> {
  const { data, error } = await client
    .from('demo_themes')
    .select('*')
    .eq('organization_id', orgId)
    .order('created_at', { ascending: true })
  if (error) throw error
  return (data ?? []) as DemoTheme[]
}

export async function createTheme(
  client: SupabaseClient,
  orgId: string,
  name: string,
  colors: DemoThemeColors,
): Promise<DemoTheme> {
  const { data, error } = await client
    .from('demo_themes')
    .insert({ organization_id: orgId, name, colors })
    .select('*')
    .single()
  if (error) throw error
  return data as DemoTheme
}

export async function updateTheme(
  client: SupabaseClient,
  id: string,
  patch: Partial<Pick<DemoTheme, 'name' | 'colors'>>,
): Promise<void> {
  const { error } = await client
    .from('demo_themes')
    .update({ ...patch, updated_at: new Date().toISOString() })
    .eq('id', id)
  if (error) throw error
}

export async function deleteTheme(client: SupabaseClient, id: string): Promise<void> {
  const { error } = await client.from('demo_themes').delete().eq('id', id)
  if (error) throw error
}

/** Make `id` the workspace default. Clear-then-set keeps the partial unique
 *  index (one default per org) satisfied. */
export async function setDefaultTheme(client: SupabaseClient, orgId: string, id: string): Promise<void> {
  const clear = await client
    .from('demo_themes')
    .update({ is_default: false })
    .eq('organization_id', orgId)
    .eq('is_default', true)
  if (clear.error) throw clear.error
  const set = await client.from('demo_themes').update({ is_default: true }).eq('id', id)
  if (set.error) throw set.error
}

export async function getDefaultTheme(client: SupabaseClient, orgId: string): Promise<DemoTheme | null> {
  const { data, error } = await client
    .from('demo_themes')
    .select('*')
    .eq('organization_id', orgId)
    .eq('is_default', true)
    .maybeSingle()
  if (error) throw error
  return (data as DemoTheme | null) ?? null
}

/** Snapshot a theme into a demo.style patch (spread over the existing style). */
export function themeToStylePatch(theme: DemoTheme): Partial<DemoStyle> {
  const c = theme.colors ?? {}
  return {
    color: c.color,
    beaconStyle: c.beaconStyle,
    cardBg: c.cardBg,
    buttonBg: c.buttonBg,
    buttonText: c.buttonText,
    themeId: theme.id,
  }
}
