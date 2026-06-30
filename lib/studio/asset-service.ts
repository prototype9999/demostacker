import type { SupabaseClient, User } from '@supabase/supabase-js'
import type { AssetKind, LibraryAsset } from './types'
import { kindFromFile } from './types'
import { uploadLibraryAsset, removeLibraryAsset } from './storage'

// CRUD for the personal Library (the "My assets" tab). Mirrors the graceful,
// null-guarded style of demo-service.ts; the file objects live in the public
// `media` bucket, only the metadata rows live here.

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
  file: File,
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
 * Upload one file into the Library and persist its metadata row. Detects the
 * asset kind, probes cheap dimensions/duration, uploads to the `media` bucket,
 * then inserts the row. Returns the stored asset.
 */
export async function createAsset(
  client: SupabaseClient,
  user: User,
  file: File,
): Promise<LibraryAsset> {
  const id = crypto.randomUUID()
  const kind = kindFromFile(file)
  const probed = await probeMedia(file, kind)
  const url = await uploadLibraryAsset(client, user, id, file)
  const row = {
    id,
    user_id: user.id,
    name: file.name,
    kind,
    url,
    mime: file.type || null,
    size_bytes: file.size || null,
    width: probed.width ?? null,
    height: probed.height ?? null,
    duration: probed.duration ?? null,
    tags: [],
  }
  const { data, error } = await client.from('library_assets').insert(row).select('*').single()
  if (error) throw error
  return mapAsset(data as AssetRow)
}

/** Rename an asset (updates the display name only; the stored object keeps its id). */
export async function renameAsset(
  client: SupabaseClient,
  id: string,
  name: string,
): Promise<void> {
  const { error } = await client
    .from('library_assets')
    .update({ name, updated_at: new Date().toISOString() })
    .eq('id', id)
  if (error) throw error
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
