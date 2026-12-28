import type { SupabaseClient, User } from '@supabase/supabase-js'
import { createDemo, duplicateDemo, listDemos, replaceSteps, setDemoStatus, updateDemo } from '@/lib/studio/demo-service'
import { createHub, deleteHub, listOwnHubs, updateHub } from '@/lib/studio/hub-service'
import type { Hub } from '@/lib/studio/hub-types'
import type { DemoListItem, DemoWithSteps } from '@/lib/studio/types'
import {
  SAMPLE_HUB_KEY,
  SAMPLE_IDS,
  SAMPLE_TAG,
  TEMPLATE_TAG,
  explainerDemo,
  gettingStartedDemo,
  isSampleDemo,
  lumenTemplateDemo,
  sampleHubContent,
  sampleHubName,
  samplePlayUrl,
  type SampleText,
} from './sample-catalog'
import i18n from '@/lib/i18n'
import { copyLocalDemo, getLocalDemo, seedLocalSamples } from './local-demos'
import { loadWelcomeState, saveWelcomeState, type WelcomeState } from './welcome-state'

export function isSampleHub(hub: Hub): boolean {
  return hub.page?.sampleKey === SAMPLE_HUB_KEY
}

function sampleDemoReady(demo: DemoListItem | undefined, source: DemoWithSteps): boolean {
  return !!demo && demo.status === 'published' && demo.stepCount >= source.steps.length
}

async function writeDemoBody(
  client: SupabaseClient,
  id: string,
  source: DemoWithSteps,
): Promise<void> {
  // Tag immediately so a later failure cannot leave an untagged starter demo
  // that the next seed attempt would treat as ordinary user content.
  await updateDemo(client, id, {
    description: source.description,
    intro: source.intro,
    outro: source.outro,
    tags: source.tags,
    autoplay: source.autoplay,
    assets: source.assets,
  })
  await replaceSteps(
    client,
    id,
    source.steps.map((s) => ({ ...s, id: crypto.randomUUID() })),
  )
  await setDemoStatus(client, id, 'published')
}

async function persistDemo(
  client: SupabaseClient,
  user: User,
  source: DemoWithSteps,
): Promise<DemoListItem> {
  const created = await createDemo(client, user, source.title, source.demo_type)
  await writeDemoBody(client, created.id, source)
  const listed = (await listDemos(client, user)).find((d) => d.id === created.id)
  return listed ?? { ...created, status: 'published', tags: source.tags, cover: source.steps[0]?.image_url, stepCount: source.steps.length }
}

/** Reuse a tagged sample only when it is complete; otherwise finish the same row. */
async function ensureDemo(
  client: SupabaseClient,
  user: User,
  existing: DemoListItem | undefined,
  source: DemoWithSteps,
): Promise<DemoListItem> {
  if (existing && sampleDemoReady(existing, source)) return existing
  if (!existing) return persistDemo(client, user, source)
  await writeDemoBody(client, existing.id, source)
  const listed = (await listDemos(client, user)).find((d) => d.id === existing.id)
  return listed ?? { ...existing, status: 'published', tags: source.tags, cover: source.steps[0]?.image_url, stepCount: source.steps.length }
}

/** Prefer the saved sample id, then the oldest tagged row, so a later duplicate is left alone. */
function findSampleDemo(
  demos: DemoListItem[],
  savedId: string | undefined,
  match: (demo: DemoListItem) => boolean,
): DemoListItem | undefined {
  if (savedId) {
    const saved = demos.find((demo) => demo.id === savedId)
    if (saved) return saved
  }
  return demos
    .filter(match)
    .sort((a, b) => a.created_at.localeCompare(b.created_at))[0]
}

function hubHasContent(hub: Hub): boolean {
  return (hub.content?.topics ?? []).some((topic) => (topic.videos ?? []).length > 0)
}

async function markSampleHub(
  client: SupabaseClient | null,
  user: User | null,
  hub: Hub,
): Promise<void> {
  try {
    await updateHub(client, user, hub.id, { page: { ...(hub.page ?? {}), sampleKey: SAMPLE_HUB_KEY } })
  } catch (first) {
    try {
      await updateHub(client, user, hub.id, { page: { ...(hub.page ?? {}), sampleKey: SAMPLE_HUB_KEY } })
    } catch {
      await deleteHub(client, user, hub.id).catch(() => {})
      throw first
    }
  }
}

async function ensureSampleHub(
  client: SupabaseClient | null,
  user: User | null,
  existing: Hub | undefined,
  input: { name: string; organizationId: string | null; content: ReturnType<typeof sampleHubContent> },
): Promise<Hub> {
  let hub = existing
  if (!hub) {
    hub = await createHub(client, user, {
      name: input.name,
      layout: 'stack',
      boothEnabled: false,
      organizationId: input.organizationId,
    })
    await markSampleHub(client, user, hub)
  }
  if (!isSampleHub(hub) || !hubHasContent(hub)) {
    await updateHub(client, user, hub.id, {
      content: input.content,
      page: { ...(hub.page ?? {}), sampleKey: SAMPLE_HUB_KEY },
      brand: { ...(hub.brand ?? {}), stack_items: 'nested' },
    })
  }
  return { ...hub, page: { ...(hub.page ?? {}), sampleKey: SAMPLE_HUB_KEY }, content: hubHasContent(hub) ? hub.content : input.content }
}

/**
 * Create the starter demos and sample hub once. Safe to call again: if the
 * provisioned flag is set, nothing is recreated even after the user deletes
 * the samples. Never creates an external share.
 */
let seedInFlight: Promise<WelcomeState> | null = null

export async function seedSampleContent(
  client: SupabaseClient | null,
  user: User | null,
  organizationId: string | null,
): Promise<WelcomeState> {
  if (seedInFlight) return seedInFlight
  seedInFlight = seedSampleContentInner(client, user, organizationId).finally(() => {
    seedInFlight = null
  })
  return seedInFlight
}

function sampleT(): SampleText {
  return (key) => String(i18n.t(key))
}

async function seedSampleContentInner(
  client: SupabaseClient | null,
  user: User | null,
  organizationId: string | null,
): Promise<WelcomeState> {
  const state = await loadWelcomeState(client, user)
  if (state.samplesProvisioned) return state

  if (!client || !user) {
    const t = sampleT()
    const getting = gettingStartedDemo(t)
    const explainer = explainerDemo(t)
    const template = lumenTemplateDemo(t)
    seedLocalSamples([getting, explainer, template])
    const hubs = await listOwnHubs(null, null)
    const hub = await ensureSampleHub(null, null, hubs.find((h) => isSampleHub(h)), {
      name: sampleHubName(t),
      organizationId: null,
      content: sampleHubContent(samplePlayUrl(SAMPLE_IDS.gettingStarted), t),
    })
    return saveWelcomeState(null, null, {
      samplesProvisioned: true,
      gettingStartedId: getting.id,
      explainerId: explainer.id,
      templateId: template.id,
      hubId: hub.id,
    })
  }

  // Do not treat a failed list as an empty workspace — that would seed samples
  // over an existing account when the network or API is briefly unavailable.
  const existing = await listDemos(client, user)
  const hubs = await listOwnHubs(client, user)
  const t = sampleT()
  let gs = findSampleDemo(existing, state.gettingStartedId, (d) => !!d.tags?.includes(SAMPLE_TAG) && d.demo_type === 'standard' && !d.tags?.includes(TEMPLATE_TAG))
  let ex = findSampleDemo(existing, state.explainerId, (d) => d.demo_type === 'video' && isSampleDemo(d.tags))
  let tm = findSampleDemo(existing, state.templateId, (d) => !!d.tags?.includes(TEMPLATE_TAG))
  let hub = hubs.find((h) => isSampleHub(h))

  gs = await ensureDemo(client, user, gs, gettingStartedDemo(t))
  ex = await ensureDemo(client, user, ex, explainerDemo(t))
  tm = await ensureDemo(client, user, tm, lumenTemplateDemo(t))
  hub = await ensureSampleHub(client, user, hub, {
    name: sampleHubName(t),
    organizationId,
    content: sampleHubContent(samplePlayUrl(SAMPLE_IDS.gettingStarted, gs.share_token), t),
  })
  // Leave the sample hub as Draft so it does not take over the sidebar Live hub
  // switch, and never create a public share (that would spend the Free plan slot).
  return saveWelcomeState(client, user, {
    samplesProvisioned: true,
    gettingStartedId: gs.id,
    explainerId: ex.id,
    templateId: tm.id,
    hubId: hub.id,
    gettingStartedToken: gs.share_token,
  })
}

/** Copy the Lumen template. The original sample stays published and unchanged. */
export async function copyTemplateDemo(
  client: SupabaseClient | null,
  user: User | null,
  templateId: string | undefined,
  copyLabel = 'copy',
): Promise<{ id: string; playUrl: string }> {
  if (client && user) {
    let id = templateId
    if (!id) {
      const listed = await listDemos(client, user)
      id = findSampleDemo(listed, undefined, (d) => !!d.tags?.includes(TEMPLATE_TAG))?.id
    }
    if (!id) throw new Error('Template demo is not available')
    const copy = await duplicateDemo(client, user, id, copyLabel)
    await updateDemo(client, copy.id, {
      tags: (copy.tags ?? []).filter((tag) => tag !== SAMPLE_TAG && tag !== TEMPLATE_TAG),
    })
    return { id: copy.id, playUrl: `/studio/edit/?id=${copy.id}` }
  }
  const source = (templateId && getLocalDemo(templateId)) || lumenTemplateDemo()
  const copy = copyLocalDemo(source, `${source.title} (${copyLabel})`)
  return { id: copy.id, playUrl: `/d/?local=${encodeURIComponent(copy.id)}` }
}

export function workspaceLooksNew(demos: DemoListItem[], hubs: Hub[]): boolean {
  const realDemos = demos.filter((d) => !isSampleDemo(d.tags))
  const realHubs = hubs.filter((h) => !isSampleHub(h))
  return realDemos.length === 0 && realHubs.length === 0
}
