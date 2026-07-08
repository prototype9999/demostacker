import type { SupabaseClient, User } from '@supabase/supabase-js'
import type { DemoStep, DemoType, DraftFrame } from './types'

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
 * Upload one Video Mix source recording and return its public URL. Unlike
 * `uploadDemoVideo` (single fixed `source.<ext>`), each asset gets its own path so
 * a demo can hold several source recordings (the `demos.assets` list). Steps cut
 * from a source reference it via `DemoStep.clip.src`.
 */
export async function uploadDemoAsset(
  client: SupabaseClient,
  user: User,
  demoId: string,
  assetId: string,
  blob: Blob,
): Promise<string> {
  const ext = blob.type.includes('mp4') ? 'mp4' : 'webm'
  const path = `${user.id}/demos/${demoId}/sources/${assetId}.${ext}`
  const { error } = await client.storage.from(BUCKET).upload(path, blob, {
    upsert: true,
    contentType: blob.type || 'video/webm',
  })
  if (error) throw error
  return client.storage.from(BUCKET).getPublicUrl(path).data.publicUrl
}

/**
 * Upload captured draft frames into a demo and return the resulting steps, ready
 * to append to the demo's existing step list. Shared by the in-editor capture
 * overlay (the New Demo "Capture Now" flow lands in the editor, where capture and
 * editing now live together).
 *
 * For Video Mix the clips reference a source recording: pass `videoUrl` to build
 * clips against an already-stored asset, or `videoBlob` to upload the source first.
 * Frames carry a `timestamp`, paired with the next frame's time (or `videoDuration`
 * / +5s for the last one) to form each clip's trim range; a frame's explicit
 * `outTimestamp` (range capture) overrides that pairing. Image uploads and
 * Standard demos stay frozen frames.
 *
 * `startPosition` is the index the first new step takes, so callers appending to a
 * non-empty demo keep positions contiguous.
 */
export async function framesToSteps(
  client: SupabaseClient,
  user: User,
  demoId: string,
  frames: DraftFrame[],
  opts: {
    mode: DemoType
    /** Existing source URL — clips reference it directly (no upload). */
    videoUrl?: string | null
    /** Raw source to upload first when no `videoUrl` is given. */
    videoBlob?: Blob | null
    /** Source duration (seconds) — used as the last clip's out point. */
    videoDuration?: number
    startPosition?: number
    onVideoUpload?: () => void
    onStepUpload?: (current: number, total: number) => void
  },
): Promise<DemoStep[]> {
  const { mode, videoBlob, videoDuration, startPosition = 0 } = opts

  let videoUrl: string | null = opts.videoUrl ?? null
  if (mode === 'video' && !videoUrl && videoBlob) {
    opts.onVideoUpload?.()
    videoUrl = await uploadDemoVideo(client, user, demoId, videoBlob)
  }

  const steps: DemoStep[] = []
  for (let i = 0; i < frames.length; i++) {
    const f = frames[i]
    opts.onStepUpload?.(i + 1, frames.length)
    const stepId = crypto.randomUUID()
    const imageUrl = await uploadScreenshot(client, user, demoId, stepId, f.blob)
    const isClip = videoUrl != null && f.timestamp != null
    const nextTs = frames[i + 1]?.timestamp
    const inTs = f.timestamp ?? 0
    const outTs =
      f.outTimestamp != null && f.outTimestamp > inTs
        ? f.outTimestamp
        : nextTs != null && nextTs > inTs
          ? nextTs
          : videoDuration != null && videoDuration > inTs
            ? videoDuration
            : inTs + 5
    steps.push({
      id: stepId,
      position: startPosition + i,
      image_url: imageUrl,
      image_width: f.width,
      image_height: f.height,
      hotspots: [],
      ...(mode === 'video'
        ? isClip
          ? { media_kind: 'clip' as const, clip: { src: videoUrl!, in: inTs, out: outTs, speed: 1 } }
          : { media_kind: 'still' as const }
        : {}),
    })
  }
  return steps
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

/**
 * Upload a personal Library asset (video / image / slide deck / PDF) and return its
 * public URL. Namespaced under the user's id in a `library/` subfolder to satisfy
 * the `media` bucket's first-segment-is-userId RLS, keyed by the asset's id so the
 * stored object and its metadata row stay in sync.
 */
export async function uploadLibraryAsset(
  client: SupabaseClient,
  user: User,
  assetId: string,
  file: File,
): Promise<string> {
  const ext = (file.name.split('.').pop() || 'bin').toLowerCase()
  const path = `${user.id}/library/${assetId}.${ext}`
  const { error } = await client.storage.from(BUCKET).upload(path, file, {
    upsert: true,
    contentType: file.type || undefined,
  })
  if (error) throw error
  return client.storage.from(BUCKET).getPublicUrl(path).data.publicUrl
}

/**
 * Upload a Library asset's auto-captured JPEG cover and return its public URL.
 * Lives next to the asset object as `<assetId>.thumb.jpg`.
 */
export async function uploadLibraryAssetThumb(
  client: SupabaseClient,
  user: User,
  assetId: string,
  blob: Blob,
): Promise<string> {
  const path = `${user.id}/library/${assetId}.thumb.jpg`
  const { error } = await client.storage.from(BUCKET).upload(path, blob, {
    upsert: true,
    contentType: 'image/jpeg',
  })
  if (error) throw error
  return client.storage.from(BUCKET).getPublicUrl(path).data.publicUrl
}

/**
 * Remove a stored Library asset's object and its cover (best-effort cleanup on
 * delete — `remove()` silently skips paths that don't exist). The extension is
 * recovered from the stored public URL.
 */
export async function removeLibraryAsset(
  client: SupabaseClient,
  user: User,
  assetId: string,
  url: string,
): Promise<void> {
  const ext = (url.split('?')[0].split('.').pop() || 'bin').toLowerCase()
  await client.storage.from(BUCKET).remove([
    `${user.id}/library/${assetId}.${ext}`,
    `${user.id}/library/${assetId}.thumb.jpg`,
  ])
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
