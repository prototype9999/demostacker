import type { SupabaseClient, User } from '@supabase/supabase-js'

// Reuses the existing public `media` bucket (same bucket the content Admin uploads to).
// The bucket's RLS requires the FIRST path segment to be the user's id, so screenshots
// are namespaced under <userId>/demos/<demoId>/<stepId>.jpg.
const BUCKET = 'media'

export function screenshotPath(userId: string, demoId: string, stepId: string): string {
  return `${userId}/demos/${demoId}/${stepId}.jpg`
}

/**
 * Upload a screenshot blob and return its public URL.
 * Throws if Supabase isn't configured — callers should guard accordingly.
 */
export async function uploadScreenshot(
  client: SupabaseClient,
  user: User,
  demoId: string,
  stepId: string,
  blob: Blob,
): Promise<string> {
  const path = screenshotPath(user.id, demoId, stepId)
  const { error } = await client.storage.from(BUCKET).upload(path, blob, {
    upsert: true,
    contentType: blob.type || 'image/jpeg',
  })
  if (error) throw error
  return client.storage.from(BUCKET).getPublicUrl(path).data.publicUrl
}

/** Remove all stored screenshots for a demo (best-effort cleanup on delete). */
export async function removeDemoScreenshots(
  client: SupabaseClient,
  user: User,
  demoId: string,
): Promise<void> {
  const prefix = `${user.id}/demos/${demoId}`
  const { data } = await client.storage.from(BUCKET).list(prefix)
  if (!data?.length) return
  await client.storage.from(BUCKET).remove(data.map((f) => `${prefix}/${f.name}`))
}
