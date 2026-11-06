// Owner-admin data layer for organizations + profiles. All calls go through the
// superadmin RLS policies (see 20260612000001_organizations.sql); a non-superadmin
// simply gets empty reads and rejected writes. Mirrors lib/studio/demo-service.ts.

import type { SupabaseClient } from '@supabase/supabase-js'
import type { RoiConfig } from '@/lib/roi-config'
import type { Organization, OrgFeatures, OrgWithUsage, Profile, ProfileRole } from '@/lib/org-types'

/** Short, human-friendly join code, e.g. "ACME-7Q2K". */
export function generateCode(name = ''): string {
  const prefix = (name.replace(/[^a-zA-Z]/g, '').slice(0, 4) || 'ORG').toUpperCase()
  const rand = Math.random().toString(36).slice(2, 6).toUpperCase()
  return `${prefix}-${rand}`
}

export async function listOrganizations(client: SupabaseClient): Promise<OrgWithUsage[]> {
  const [{ data: orgs, error: orgErr }, { data: profiles, error: pErr }] = await Promise.all([
    client.from('organizations').select('*').order('created_at', { ascending: true }),
    client.from('profiles').select('organization_id'),
  ])
  if (orgErr) throw orgErr
  if (pErr) throw pErr

  const counts = new Map<string, number>()
  for (const p of profiles ?? []) {
    const id = (p as { organization_id: string | null }).organization_id
    if (id) counts.set(id, (counts.get(id) ?? 0) + 1)
  }
  return (orgs ?? []).map((o) => ({
    ...(o as Organization),
    member_count: counts.get((o as Organization).id) ?? 0,
  }))
}

export async function createOrganization(
  client: SupabaseClient,
  input: { name: string; join_code: string; seat_limit: number; features: OrgFeatures },
): Promise<Organization> {
  const { data, error } = await client
    .from('organizations')
    .insert(input)
    .select('*')
    .single()
  if (error) throw error
  return data as Organization
}

export async function updateOrganization(
  client: SupabaseClient,
  id: string,
  patch: Partial<Pick<Organization, 'name' | 'join_code' | 'seat_limit' | 'features'>>,
): Promise<void> {
  const { error } = await client.from('organizations').update(patch).eq('id', id)
  if (error) throw error
}

export async function deleteOrganization(client: SupabaseClient, id: string): Promise<void> {
  const { error } = await client.from('organizations').delete().eq('id', id)
  if (error) throw error
}

/**
 * Rename the caller's OWN organization (admin tier or platform owner). Routed
 * through the org_rename SECURITY DEFINER RPC (20260625000001): direct UPDATEs to
 * public.organizations are superadmin-only, so an org admin renames via this
 * own-org-checked function. The org is re-derived from auth.uid() server-side.
 */
export async function renameOrganization(client: SupabaseClient, name: string): Promise<void> {
  const { error } = await client.rpc('org_rename', { new_name: name })
  if (error) throw error
}

export async function listProfiles(client: SupabaseClient): Promise<Profile[]> {
  const { data, error } = await client
    .from('profiles')
    .select('*')
    .order('created_at', { ascending: true })
  if (error) throw error
  return (data ?? []) as Profile[]
}

/**
 * Move a user into an organization (or clear membership with null).
 * Routed through a SECURITY DEFINER RPC: direct UPDATEs to profiles.organization_id
 * are blocked for the `authenticated` role (column-level grants prevent privilege
 * escalation), so the owner reassigns via this owner-checked function.
 */
export async function setProfileOrganization(
  client: SupabaseClient,
  userId: string,
  organizationId: string | null,
): Promise<void> {
  const { error } = await client.rpc('admin_set_user_organization', {
    target_user: userId,
    target_org: organizationId,
  })
  if (error) throw error
}

/**
 * Set a user's tier/role. Routed through the same SECURITY DEFINER RPC the Org
 * Admin page uses; its superadmin branch updates any user across orgs and refuses
 * to modify a platform-owner row.
 */
/** Save this org's ROI calculator settings. Org admin or platform owner. */
export async function saveRoiConfig(client: SupabaseClient, config: RoiConfig): Promise<void> {
  const { error } = await client.rpc('org_set_roi_config', { config })
  if (error) throw error
}

export async function setProfileRole(
  client: SupabaseClient,
  userId: string,
  role: ProfileRole,
): Promise<void> {
  const { error } = await client.rpc('admin_set_user_role', {
    target_user: userId,
    new_role: role,
  })
  if (error) throw error
}
