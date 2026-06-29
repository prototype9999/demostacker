import type { SupabaseClient, User } from '@supabase/supabase-js'

// Reuses the existing public `media` bucket (same bucket the content Admin uploads to).
// The bucket's RLS requires the FIRST path segment to be the user's id, so screenshots
// are namespaced under <userId>/demos/<demoId>/<stepId>.jpg.
const BUCKET = 'media'

export function screenshotPath(userId: string, demoId: string, stepId: string, ext = 'jpg'): string {
  return `${userId}/demos/${demoId}/${stepId}.${ext}`
}

/** File extension matching an image blob's MIME type (PNG screenshots stay lossless). */
function imageExt(type: string): string {
  if (type === 'image/png') return 'png'
  if (type === 'image/webp') return 'webp'
  return 'jpg'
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
  const path = screenshotPath(user.id, demoId, stepId, imageExt(blob.type))
  const { error } = await client.storage.from(BUCKET).upload(path, blob, {
    upsert: true,
    contentType: blob.type || 'image/jpeg',
  })
  if (error) throw error
  return client.storage.from(BUCKET).getPublicUrl(path).data.publicUrl
}

/**
 * Upload a profile avatar photo and return its public URL. Namespaced under the
 * user's id (first path segment) to satisfy the `media` bucket's RLS, the same way
 * screenshots are. A timestamp in the name busts the CDN cache on re-upload.
 */
export async function uploadAvatar(
  client: SupabaseClient,
  user: User,
  blob: Blob,
): Promise<string> {
  const path = `${user.id}/avatar/${Date.now()}.jpg`
  const { error } = await client.storage.from(BUCKET).upload(path, blob, {
    upsert: true,
    contentType: blob.type || 'image/jpeg',
  })
  if (error) throw error
  return client.storage.from(BUCKET).getPublicUrl(path).data.publicUrl
}

/**
 * Upload a Video Mix source recording and return its public URL. Video Mix steps
 * reference trimmed ranges of this single file. Namespaced under the user's id to
 * satisfy the `media` bucket's RLS.
 */
export async function uploadDemoVideo(
  client: SupabaseClient,
  user: User,
  demoId: string,
  blob: Blob,
): Promise<string> {
  const ext = blob.type.includes('mp4') ? 'mp4' : 'webm'
  const path = `${user.id}/demos/${demoId}/source.${ext}`
  const { error } = await client.storage.from(BUCKET).upload(path, blob, {
    upsert: true,
    contentType: blob.type || 'video/webm',
  })
  if (error) throw error
  return client.storage.from(BUCKET).getPublicUrl(path).data.publicUrl
}

/**
 * Upload an image/video file for a media-modal element and return its public URL.
 * Namespaced under the user's id to satisfy the `media` bucket's RLS.
 */
export async function uploadElementMedia(
  client: SupabaseClient,
  user: User,
  demoId: string,
  file: File,
): Promise<string> {
  const ext = (file.name.split('.').pop() || 'bin').toLowerCase()
  const path = `${user.id}/demos/${demoId}/media/${crypto.randomUUID()}.${ext}`
  const { error } = await client.storage.from(BUCKET).upload(path, file, {
    upsert: true,
    contentType: file.type || undefined,
  })
  if (error) throw error
  return client.storage.from(BUCKET).getPublicUrl(path).data.publicUrl
}

/**
 * Upload a Sandbox Mode screen (a self-contained HTML clone) and return its public
 * URL. Namespaced under the user's id to satisfy the `media` bucket's RLS, in a
 * `screens/` subfolder so it doesn't collide with screenshot step ids.
 */
export async function uploadSandboxScreen(
  client: SupabaseClient,
  user: User,
  demoId: string,
  screenId: string,
  htmlBlob: Blob,
): Promise<string> {
  const path = `${user.id}/demos/${demoId}/screens/${screenId}.html`
  const { error } = await client.storage.from(BUCKET).upload(path, htmlBlob, {
    upsert: true,
    contentType: 'text/html',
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
