import type { SupabaseClient, User } from '@supabase/supabase-js'
import type { AssetKind, LibraryAsset } from './types'
import { kindFromFile } from './types'
import { uploadLibraryAsset, uploadLibraryAssetThumb, removeLibraryAsset } from './storage'
import { extractCoverBlob } from './frame-extraction'
import { extractPdfCoverBlob } from './pdf-cover'

// CRUD for the personal Library (the "My assets" tab). Mirrors the graceful,
// null-guarded style of demo-service.ts; the file objects live in the public
// `media` bucket, only the metadata rows live here.

/** Upload ceiling for library files — keep in step with the media bucket's
 *  file_size_limit (20260827000001_media_bucket_500mb.sql) and the project's
 *  global upload cap in the Supabase dashboard. Uploaders check this up front
 *  so an oversized file gets a message naming the limit, not a server 413. */
export const MAX_UPLOAD_MB = 500
export const MAX_UPLOAD_BYTES = MAX_UPLOAD_MB * 1024 * 1024

interface AssetRow {
  id: string
  user_id: string
  name: string
  kind: string
  url: string
  mime: string | null
  size_bytes: number | null
  width: number | null
  height: number | null
  duration: number | null
  tags: unknown
  description: string | null
  thumb_url: string | null
  created_at: string
  updated_at: string
}

function mapAsset(row: AssetRow): LibraryAsset {
  return {
    id: row.id,
    user_id: row.user_id,
    name: row.name,
    kind: (row.kind as AssetKind) ?? 'pdf',
    url: row.url,
    mime: row.mime,
    size_bytes: row.size_bytes,
    width: row.width,
    height: row.height,
    duration: row.duration,
    tags: Array.isArray(row.tags) ? (row.tags as string[]) : [],
    description: row.description,
    thumb_url: row.thumb_url,
    created_at: row.created_at,
    updated_at: row.updated_at,
  }
}

/** List the signed-in user's Library assets, newest first. */
export async function listAssets(client: SupabaseClient, user: User): Promise<LibraryAsset[]> {
  const { data, error } = await client
    .from('library_assets')
    .select('*')
    .eq('user_id', user.id)
    .order('created_at', { ascending: false })
  if (error) throw error
  return (data ?? []).map((row) => mapAsset(row as AssetRow))
}

/**
 * Probe cheap, render-relevant metadata client-side before upload: pixel
 * dimensions for images, and duration + dimensions for videos. Best-effort —
 * resolves to an empty object if the browser can't decode the file (e.g. SSR,
 * or an exotic codec). Slides/PDFs carry no quick dimensions, so they're skipped.
 */
async function probeMedia(
  file: Blob,
  kind: AssetKind,
): Promise<{ width?: number; height?: number; duration?: number }> {
  if (typeof window === 'undefined' || typeof document === 'undefined') return {}
  const objectUrl = URL.createObjectURL(file)
  try {
    if (kind === 'image' && !file.type.includes('svg')) {
      return await new Promise((resolve) => {
        const img = new Image()
        img.onload = () => resolve({ width: img.naturalWidth, height: img.naturalHeight })
        img.onerror = () => resolve({})
        img.src = objectUrl
      })
    }
    if (kind === 'video') {
      return await new Promise((resolve) => {
        const v = document.createElement('video')
        v.preload = 'metadata'
        v.onloadedmetadata = () =>
          resolve({
            width: v.videoWidth || undefined,
            height: v.videoHeight || undefined,
            duration: Number.isFinite(v.duration) ? Math.round(v.duration) : undefined,
          })
        v.onerror = () => resolve({})
        v.src = objectUrl
      })
    }
    return {}
  } finally {
    URL.revokeObjectURL(objectUrl)
  }
}

/**
 * Upload a blob into the Library and persist its metadata row. This is the core
 * creator: it probes cheap dimensions/duration, uploads to the `media` bucket
 * under `library/<id>.<ext>`, then inserts the row. `name` is required (a raw
 * recording Blob has none); `kind` and `tags` default from the name/empty.
 *
 * Used both by the "My assets" file upload (a `File` is a `Blob`) and by the
 * demo-capture flow, which saves a recorded Video Mix source into the Library
 * tagged with the demo it was built for.
 */
export async function createLibraryAssetFromBlob(
  client: SupabaseClient,
  user: User,
  blob: Blob,
  opts: { name: string; kind?: AssetKind; tags?: string[]; description?: string },
): Promise<LibraryAsset> {
  const id = crypto.randomUUID()
  const kind = opts.kind ?? kindFromFile({ name: opts.name, type: blob.type })
  const probed = await probeMedia(blob, kind)
  // uploadLibraryAsset reads `.name`/`.type`; wrap a bare Blob in a named File.
  const file = blob instanceof File ? blob : new File([blob], opts.name, { type: blob.type })
  const url = await uploadLibraryAsset(client, user, id, file)
  // Videos get an auto-captured cover, PDFs a first-page render, for the
  // Library card. Best-effort: an undecodable file keeps its placeholder.
  let thumb_url: string | null = null
  if (kind === 'video' || kind === 'pdf') {
    try {
      const cover = kind === 'video' ? await extractCoverBlob(blob) : await extractPdfCoverBlob(blob)
      thumb_url = await uploadLibraryAssetThumb(client, user, id, cover)
    } catch {
      thumb_url = null
    }
  }
  const row = {
    id,
    user_id: user.id,
    name: opts.name,
    kind,
    url,
    mime: blob.type || null,
    size_bytes: blob.size || null,
    width: probed.width ?? null,
    height: probed.height ?? null,
    duration: probed.duration ?? null,
    tags: opts.tags ?? [],
    description: opts.description?.trim() || null,
    thumb_url,
  }
  const { data, error } = await client.from('library_assets').insert(row).select('*').single()
  if (error) throw error
  return mapAsset(data as AssetRow)
}

/**
 * Upload one file into the Library and persist its metadata row. Detects the
 * asset kind from the filename and delegates to {@link createLibraryAssetFromBlob}.
 */
export async function createAsset(
  client: SupabaseClient,
  user: User,
  file: File,
): Promise<LibraryAsset> {
  return createLibraryAssetFromBlob(client, user, file, { name: file.name, kind: kindFromFile(file) })
}

/** Update an asset's editable details (name / description / tags); only defined keys are written. */
export async function updateAssetDetails(
  client: SupabaseClient,
  id: string,
  patch: { name?: string; description?: string | null; tags?: string[] },
): Promise<void> {
  const update: Record<string, unknown> = { updated_at: new Date().toISOString() }
  if (patch.name !== undefined) update.name = patch.name
  if (patch.description !== undefined) update.description = patch.description?.trim() || null
  if (patch.tags !== undefined) update.tags = patch.tags
  const { error } = await client.from('library_assets').update(update).eq('id', id)
  if (error) throw error
}

/**
 * Backfill the cover of an already-uploaded video or PDF (assets that predate
 * covers, or whose capture failed at upload). Never throws — resolves to the
 * new thumb_url, or null when nothing was (or could be) generated.
 */
export async function ensureAssetCover(
  client: SupabaseClient,
  user: User,
  asset: LibraryAsset,
): Promise<string | null> {
  if ((asset.kind !== 'video' && asset.kind !== 'pdf') || asset.thumb_url) return asset.thumb_url ?? null
  try {
    const cover =
      asset.kind === 'video'
        ? await extractCoverBlob(asset.url)
        : await extractPdfCoverBlob(await (await fetch(asset.url)).blob())
    const thumb_url = await uploadLibraryAssetThumb(client, user, asset.id, cover)
    const { error } = await client
      .from('library_assets')
      .update({ thumb_url, updated_at: new Date().toISOString() })
      .eq('id', asset.id)
    if (error) return null
    return thumb_url
  } catch {
    return null
  }
}

/** Delete an asset's row and best-effort remove its stored object. */
export async function deleteAsset(
  client: SupabaseClient,
  user: User,
  asset: Pick<LibraryAsset, 'id' | 'url'>,
): Promise<void> {
  const { error } = await client.from('library_assets').delete().eq('id', asset.id)
  if (error) throw error
  try {
    await removeLibraryAsset(client, user, asset.id, asset.url)
  } catch {
    // Storage cleanup is best-effort; the metadata row is already gone.
  }
}
