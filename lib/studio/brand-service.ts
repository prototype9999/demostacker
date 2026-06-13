import type { SupabaseClient, User } from '@supabase/supabase-js'
import type { BrandProfile } from './brand-types'

// CRUD for org-level brand profiles. Reads/writes are governed by the org RLS
// in 20260613000002_brand_profiles.sql; a user with no organization simply gets
// empty reads and rejected writes. Follows the demo-service.ts null-guard style.

export async function listBrandProfiles(
  client: SupabaseClient,
  _user: User,
): Promise<BrandProfile[]> {
  // RLS scopes the result to the caller's organization; no explicit filter needed.
  const { data, error } = await client
    .from('brand_profiles')
    .select('*')
    .order('created_at', { ascending: true })
  if (error) throw error
  return (data ?? []) as BrandProfile[]
}

export async function createBrandProfile(
  client: SupabaseClient,
  user: User,
  organizationId: string,
  patch: Partial<BrandProfile> = {},
): Promise<BrandProfile> {
  const { data, error } = await client
    .from('brand_profiles')
    .insert({
      organization_id: organizationId,
      created_by: user.id,
      name: patch.name ?? 'Untitled brand',
      ...stripReadonly(patch),
    })
    .select('*')
    .single()
  if (error) throw error
  return data as BrandProfile
}

export async function updateBrandProfile(
  client: SupabaseClient,
  id: string,
  patch: Partial<BrandProfile>,
): Promise<void> {
  const { error } = await client
    .from('brand_profiles')
    .update({ ...stripReadonly(patch), updated_at: new Date().toISOString() })
    .eq('id', id)
  if (error) throw error
}

export async function deleteBrandProfile(client: SupabaseClient, id: string): Promise<void> {
  const { error } = await client.from('brand_profiles').delete().eq('id', id)
  if (error) throw error
}

/**
 * Upload a logo to the public `media` bucket and return its public URL. Mirrors
 * the upload pattern in app/(app)/studio/content/page.tsx.
 */
export async function uploadBrandLogo(
  client: SupabaseClient,
  user: User,
  file: File,
): Promise<string> {
  const sanitized = file.name.toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9.\-]/g, '')
  const path = `${user.id}/brand/${crypto.randomUUID()}-${sanitized}`
  const { data, error } = await client.storage.from('media').upload(path, file, { upsert: true })
  if (error) throw error
  return client.storage.from('media').getPublicUrl(data.path).data.publicUrl
}

/** Drop columns the DB manages so a profile object can be reused as an update patch. */
function stripReadonly(patch: Partial<BrandProfile>): Partial<BrandProfile> {
  const { id, organization_id, created_by, created_at, updated_at, ...rest } = patch
  void id; void organization_id; void created_by; void created_at; void updated_at
  return rest
}
