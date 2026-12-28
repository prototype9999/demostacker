import type { SupabaseClient, User } from '@supabase/supabase-js'
import { SAMPLE_TAG, TEMPLATE_TAG } from '@/lib/onboarding/sample-catalog'
import type {
  Demo,
  DemoStep,
  DemoWithSteps,
  DemoListItem,
  DemoAsset,
  DemoStatus,
  DemoStyle,
  DemoType,
  StepElement,
  ElementCard,
  SectionMeta,
  StepZoom,
  MediaKind,
  ClipMeta,
  VideoCallout,
} from './types'

// CRUD for demos + steps. Follows the graceful-degradation style of
// lib/config-service.ts: every call guards on a possibly-null Supabase client.

interface StepRow {
  id: string
  position: number
  image_url: string
  image_width: number | null
  image_height: number | null
  title: string | null
  caption: string | null
  hotspots: unknown[] | null
  section_id: string | null
  zoom: StepZoom | null
  ai_meta: Record<string, unknown> | null
  media_kind: MediaKind | null
  clip: ClipMeta | null
  callouts: VideoCallout[] | null
}

/**
 * Normalize a stored on-screen element. Legacy objects predate the discriminated
 * union — they have no `type` and use `tooltip` for the callout text — so they are
 * upgraded to a beacon here. Already-rich objects pass through unchanged.
 */
function mapElement(raw: unknown): StepElement | null {
  if (!raw || typeof raw !== 'object') return null
  const o = raw as Record<string, unknown>
  if (typeof o.x !== 'number' || typeof o.y !== 'number') return null

  if (!o.type || o.type === 'beacon') {
    const card =
      (o.card as ElementCard | undefined) ??
      (typeof o.tooltip === 'string' && o.tooltip ? { body: o.tooltip } : undefined)
    return {
      type: 'beacon',
      id: (o.id as string) ?? crypto.randomUUID(),
      x: o.x as number,
      y: o.y as number,
      w: (o.w as number) ?? 0,
      h: (o.h as number) ?? 0,
      label: typeof o.label === 'string' ? o.label : undefined,
      card,
      clickAdvance: o.clickAdvance === true,
      // Modern optional fields must survive the legacy upgrade — dropping them
      // here silently stripped clip timing (at/duration), styling and Clone
      // Mode targets from stored hotspots on every load.
      target: typeof o.target === 'string' ? o.target : undefined,
      color: typeof o.color === 'string' ? o.color : undefined,
      beaconStyle:
        o.beaconStyle === 'pulse' || o.beaconStyle === 'solid' || o.beaconStyle === 'outline' ? o.beaconStyle : undefined,
      spotlight: typeof o.spotlight === 'boolean' ? o.spotlight : undefined,
      backdrop: o.backdrop === true ? true : undefined,
      pauseClip: o.pauseClip === true ? true : undefined,
      at: typeof o.at === 'number' ? o.at : undefined,
      duration: typeof o.duration === 'number' ? o.duration : undefined,
    }
  }
  return raw as StepElement
}

function mapStep(row: StepRow): DemoStep {
  return {
    id: row.id,
    position: row.position,
    image_url: row.image_url,
    image_width: row.image_width ?? undefined,
    image_height: row.image_height ?? undefined,
    title: row.title ?? undefined,
    caption: row.caption ?? undefined,
    hotspots: Array.isArray(row.hotspots)
      ? row.hotspots.map(mapElement).filter((e): e is StepElement => e !== null)
      : [],
    section_id: row.section_id ?? undefined,
    zoom: row.zoom ?? undefined,
    ai_meta: row.ai_meta,
    media_kind: row.media_kind ?? undefined,
    clip: row.clip ?? undefined,
    callouts: Array.isArray(row.callouts) ? row.callouts : undefined,
  }
}

/**
 * List the signed-in user's demos (newest first), each with a cover thumbnail
 * (first step's screenshot) and a step count for the gallery.
 */
export async function listDemos(client: SupabaseClient, user: User): Promise<DemoListItem[]> {
  const { data, error } = await client
    .from('demos')
    .select('*, demo_steps(image_url, position)')
    .eq('user_id', user.id)
    .order('updated_at', { ascending: false })
  if (error) throw error
  return (data ?? []).map((row: Record<string, unknown>) => {
    const { demo_steps, ...demo } = row
    const steps = (demo_steps as { image_url: string; position: number }[] | undefined) ?? []
    const cover = [...steps].sort((a, b) => a.position - b.position)[0]?.image_url
    const sections = Array.isArray((demo as Record<string, unknown>).sections)
      ? ((demo as Record<string, unknown>).sections as SectionMeta[])
      : []
    const demo_type = ((demo as Record<string, unknown>).demo_type as DemoType) ?? 'standard'
    const assets = Array.isArray((demo as Record<string, unknown>).assets)
      ? ((demo as Record<string, unknown>).assets as DemoAsset[])
      : []
    const tags = Array.isArray((demo as Record<string, unknown>).tags)
      ? ((demo as Record<string, unknown>).tags as string[])
      : []
    return { ...(demo as unknown as Demo), demo_type, sections, assets, tags, cover, stepCount: steps.length }
  })
}

export interface AssetUsageRef {
  id: string
  title: string
}

/**
 * Map every media URL referenced by the user's demos to the demos using it —
 * powers the Library's "Used in N demos" indicator. Demos hold no asset ids,
 * only URLs, so usage is resolved by matching a library asset's `url` against
 * step screenshots, Video Mix clip sources, media-modal elements, and the
 * demo's source-recording list. Aggregated client-side: one query, demo-scale.
 */
export async function getAssetUsageMap(
  client: SupabaseClient,
  user: User,
): Promise<Map<string, AssetUsageRef[]>> {
  const { data, error } = await client
    .from('demos')
    .select('id, title, assets, demo_steps(image_url, hotspots, clip)')
    .eq('user_id', user.id)
  if (error) throw error

  const usage = new Map<string, AssetUsageRef[]>()
  for (const row of (data ?? []) as Record<string, unknown>[]) {
    const ref: AssetUsageRef = { id: row.id as string, title: (row.title as string) ?? '' }
    const urls = new Set<string>()
    for (const a of Array.isArray(row.assets) ? (row.assets as DemoAsset[]) : []) {
      if (a?.url) urls.add(a.url)
    }
    type UsageStepRow = { image_url?: string | null; hotspots?: unknown[] | null; clip?: ClipMeta | null }
    for (const step of Array.isArray(row.demo_steps) ? (row.demo_steps as UsageStepRow[]) : []) {
      if (step.image_url) urls.add(step.image_url)
      if (step.clip?.src) urls.add(step.clip.src)
      for (const el of Array.isArray(step.hotspots) ? step.hotspots : []) {
        const media = (el as { media?: { url?: string } } | null)?.media
        if (media?.url) urls.add(media.url)
      }
    }
    urls.forEach((url) => {
      const refs = usage.get(url)
      if (refs) refs.push(ref)
      else usage.set(url, [ref])
    })
  }
  return usage
}

/** Fetch a demo the user owns, with ordered steps. */
export async function getDemo(client: SupabaseClient, id: string): Promise<DemoWithSteps | null> {
  const { data, error } = await client
    .from('demos')
    .select('*, demo_steps(*)')
    .eq('id', id)
    .single()
  if (error) return null
  return assembleDemo(data)
}

/** Lightweight lookup of a demo's capture type, used by the editor dispatcher. */
export async function getDemoType(client: SupabaseClient, id: string): Promise<DemoType | null> {
  const { data, error } = await client.from('demos').select('demo_type').eq('id', id).single()
  if (error || !data) return null
  return ((data as { demo_type?: DemoType }).demo_type ?? 'standard') as DemoType
}

/**
 * Fetch a PUBLISHED demo by its share token — used by the public player.
 * Works with the anon client thanks to the public-read RLS policy.
 */
export async function getDemoByToken(
  client: SupabaseClient,
  token: string,
): Promise<DemoWithSteps | null> {
  const { data, error } = await client
    .from('demos')
    .select('*, demo_steps(*)')
    .eq('share_token', token)
    .eq('status', 'published')
    .single()
  if (error) return null
  return assembleDemo(data)
}

/**
 * Assemble a `demos` row (with joined `demo_steps`) into a DemoWithSteps. The
 * single place raw step rows become DemoSteps — every fetch path (editor, /d
 * player, /s share) must go through this so no step field (media_kind, clip,
 * callouts, …) is silently dropped.
 */
export function assembleDemo(data: Record<string, unknown>): DemoWithSteps {
  const { demo_steps, ...demo } = data
  const steps = ((demo_steps as StepRow[] | undefined) ?? [])
    .map(mapStep)
    .sort((a, b) => a.position - b.position)
  const sections = Array.isArray((demo as Record<string, unknown>).sections)
    ? ((demo as Record<string, unknown>).sections as SectionMeta[])
    : []
  const demo_type = ((demo as Record<string, unknown>).demo_type as DemoType) ?? 'standard'
  const assets = Array.isArray((demo as Record<string, unknown>).assets)
    ? ((demo as Record<string, unknown>).assets as DemoAsset[])
    : []
  const tags = Array.isArray((demo as Record<string, unknown>).tags)
    ? ((demo as Record<string, unknown>).tags as string[])
    : []
  return { ...(demo as unknown as Demo), demo_type, sections, assets, tags, steps }
}

/** Create an empty demo and return its row. */
export async function createDemo(
  client: SupabaseClient,
  user: User,
  title = 'Untitled demo',
  type: DemoType = 'standard',
  /** Initial style — e.g. the workspace default theme's colors. */
  style?: DemoStyle,
): Promise<Demo> {
  const { data, error } = await client
    .from('demos')
    .insert({ user_id: user.id, title, demo_type: type, ...(style ? { style } : {}) })
    .select('*')
    .single()
  if (error) throw error
  return data as Demo
}

/** Update demo metadata (title / description / status / sections). */
export async function updateDemo(
  client: SupabaseClient,
  id: string,
  patch: Partial<Pick<Demo, 'title' | 'description' | 'status' | 'sections' | 'intro' | 'outro' | 'tour' | 'tags' | 'autoplay' | 'assets' | 'style'>>,
): Promise<void> {
  const { error } = await client
    .from('demos')
    .update({ ...patch, updated_at: new Date().toISOString() })
    .eq('id', id)
  if (error) throw error
}

export async function setDemoStatus(
  client: SupabaseClient,
  id: string,
  status: DemoStatus,
): Promise<void> {
  await updateDemo(client, id, { status })
}

export async function deleteDemo(client: SupabaseClient, id: string): Promise<void> {
  const { error } = await client.from('demos').delete().eq('id', id)
  if (error) throw error
}

/**
 * Duplicate one of the caller's own demos in full — metadata and steps (with
 * fresh ids). The copy is created as a draft with its own share token. Mirrors
 * collab-service's copySharedDemo, which only carries title + steps.
 */
export async function duplicateDemo(
  client: SupabaseClient,
  user: User,
  id: string,
  copyLabel = 'copy',
): Promise<Demo> {
  const source = await getDemo(client, id)
  if (!source) throw new Error('Demo not found')

  const copy = await createDemo(client, user, `${source.title} (${copyLabel})`, source.demo_type)
  await updateDemo(client, copy.id, {
    description: source.description,
    sections: source.sections,
    intro: source.intro,
    outro: source.outro,
    tour: source.tour,
    // A copy is the user's own demo. Sample tags stay on the original only.
    tags: (source.tags ?? []).filter((tag) => tag !== SAMPLE_TAG && tag !== TEMPLATE_TAG),
    autoplay: source.autoplay,
    style: source.style,
    assets: source.assets,
  })
  const steps = source.steps.map((s) => ({ ...s, id: crypto.randomUUID() }))
  if (steps.length > 0) await replaceSteps(client, copy.id, steps)
  return copy
}

/**
 * Replace the full ordered step list for a demo. Steps are re-numbered by array
 * order. Simpler and more predictable than diffing for the MVP editor.
 */
export async function replaceSteps(
  client: SupabaseClient,
  demoId: string,
  steps: DemoStep[],
): Promise<void> {
  const { error: delError } = await client.from('demo_steps').delete().eq('demo_id', demoId)
  if (delError) throw delError

  if (steps.length === 0) return

  const rows = steps.map((s, i) => ({
    id: s.id,
    demo_id: demoId,
    position: i,
    image_url: s.image_url,
    image_width: s.image_width ?? null,
    image_height: s.image_height ?? null,
    title: s.title ?? null,
    caption: s.caption ?? null,
    hotspots: s.hotspots ?? [],
    section_id: s.section_id ?? null,
    zoom: s.zoom ?? null,
    ai_meta: s.ai_meta ?? null,
    media_kind: s.media_kind ?? 'still',
    clip: s.clip ?? null,
    callouts: s.callouts ?? [],
  }))
  const { error } = await client.from('demo_steps').insert(rows)
  if (error) throw error

  await updateDemo(client, demoId, {})
}

/**
 * Extract a human-readable message from any thrown value. Supabase errors are
 * plain objects (not Error instances), so `err.message` must be read directly.
 */
export function errorMessage(err: unknown, fallback = 'Something went wrong'): string {
  if (err instanceof Error) return err.message
  if (err && typeof err === 'object' && 'message' in err) {
    const m = (err as { message?: unknown }).message
    if (typeof m === 'string' && m) return m
  }
  return fallback
}

/** Build the public share URL for a token (honors trailingSlash routing). */
export function shareUrl(token: string): string {
  if (typeof window === 'undefined') return `/d/?token=${token}`
  return `${window.location.origin}/d/?token=${token}`
}
