import type { SupabaseClient, User } from '@supabase/supabase-js'
import { createDemo, duplicateDemo, listDemos, replaceSteps, setDemoStatus, updateDemo } from '@/lib/studio/demo-service'
import { createHub, listOwnHubs, updateHub } from '@/lib/studio/hub-service'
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
  samplePlayUrl,
} from './sample-catalog'
import { copyLocalDemo, getLocalDemo, seedLocalSamples } from './local-demos'
import { loadWelcomeState, saveWelcomeState, type WelcomeState } from './welcome-state'

export function isSampleHub(hub: Hub): boolean {
  return hub.page?.sampleKey === SAMPLE_HUB_KEY
}

async function persistDemo(
  client: SupabaseClient,
  user: User,
  source: DemoWithSteps,
): Promise<DemoListItem> {
  const created = await createDemo(client, user, source.title, source.demo_type)
  await updateDemo(client, created.id, {
    description: source.description,
    intro: source.intro,
    outro: source.outro,
    tags: source.tags,
    autoplay: source.autoplay,
    assets: source.assets,
  })
  await replaceSteps(
    client,
    created.id,
    source.steps.map((s) => ({ ...s, id: crypto.randomUUID() })),
  )
  await setDemoStatus(client, created.id, 'published')
  const listed = (await listDemos(client, user)).find((d) => d.id === created.id)
  return listed ?? { ...created, status: 'published', tags: source.tags, cover: source.steps[0]?.image_url, stepCount: source.steps.length }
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

async function seedSampleContentInner(
  client: SupabaseClient | null,
  user: User | null,
  organizationId: string | null,
): Promise<WelcomeState> {
  const state = await loadWelcomeState(client, user)
  if (state.samplesProvisioned) return state

  if (!client || !user) {
    const getting = gettingStartedDemo()
    const explainer = explainerDemo()
    const template = lumenTemplateDemo()
    seedLocalSamples([getting, explainer, template])
    const hub = await createHub(null, null, {
      name: 'Sample hub — Lumen Analytics',
      layout: 'stack',
      boothEnabled: false,
      organizationId: null,
    })
    await updateHub(null, null, hub.id, {
      content: sampleHubContent(samplePlayUrl(SAMPLE_IDS.gettingStarted)),
      page: { sampleKey: SAMPLE_HUB_KEY },
      brand: { stack_items: 'nested' },
    })
    return saveWelcomeState(null, null, {
      samplesProvisioned: true,
      gettingStartedId: getting.id,
      explainerId: explainer.id,
      templateId: template.id,
      hubId: hub.id,
    })
  }

  const existing = await listDemos(client, user).catch(() => [] as DemoListItem[])
  const hubs = await listOwnHubs(client, user).catch(() => [] as Hub[])
  const already =
    existing.some((d) => isSampleDemo(d.tags)) || hubs.some((h) => isSampleHub(h))
  if (already) {
    const gs = existing.find((d) => d.tags?.includes(SAMPLE_TAG) && d.title === gettingStartedDemo().title)
    const ex = existing.find((d) => d.demo_type === 'video' && isSampleDemo(d.tags))
    const tm = existing.find((d) => d.tags?.includes(TEMPLATE_TAG))
    const hub = hubs.find((h) => isSampleHub(h))
    return saveWelcomeState(client, user, {
      samplesProvisioned: true,
      gettingStartedId: gs?.id,
      explainerId: ex?.id,
      templateId: tm?.id,
      hubId: hub?.id,
      gettingStartedToken: gs?.share_token,
    })
  }

  const getting = await persistDemo(client, user, gettingStartedDemo())
  const explainer = await persistDemo(client, user, explainerDemo())
  const template = await persistDemo(client, user, lumenTemplateDemo())
  const hub = await createHub(client, user, {
    name: 'Sample hub — Lumen Analytics',
    layout: 'stack',
    boothEnabled: false,
    organizationId,
  })
  await updateHub(client, user, hub.id, {
    content: sampleHubContent(samplePlayUrl(SAMPLE_IDS.gettingStarted, getting.share_token)),
    page: { sampleKey: SAMPLE_HUB_KEY },
    brand: { stack_items: 'nested' },
  })
  // Leave the sample hub as Draft so it does not take over the sidebar Live hub
  // switch, and never create a public share (that would spend the Free plan slot).
  return saveWelcomeState(client, user, {
    samplesProvisioned: true,
    gettingStartedId: getting.id,
    explainerId: explainer.id,
    templateId: template.id,
    hubId: hub.id,
    gettingStartedToken: getting.share_token,
  })
}

/** Copy the Lumen template. The original sample stays published and unchanged. */
export async function copyTemplateDemo(
  client: SupabaseClient | null,
  user: User | null,
  templateId: string | undefined,
): Promise<{ id: string; playUrl: string }> {
  if (client && user && templateId) {
    const copy = await duplicateDemo(client, user, templateId, 'copy')
    await updateDemo(client, copy.id, {
      tags: (copy.tags ?? []).filter((t) => t !== SAMPLE_TAG && t !== TEMPLATE_TAG),
    })
    return { id: copy.id, playUrl: `/studio/edit/?id=${copy.id}` }
  }
  const source = (templateId && getLocalDemo(templateId)) || lumenTemplateDemo()
  const copy = copyLocalDemo(source, `${source.title} (copy)`)
  return { id: copy.id, playUrl: `/d/?local=${encodeURIComponent(copy.id)}` }
}

export function workspaceLooksNew(demos: DemoListItem[], hubs: Hub[]): boolean {
  const realDemos = demos.filter((d) => !isSampleDemo(d.tags))
  const realHubs = hubs.filter((h) => !isSampleHub(h))
  return realDemos.length === 0 && realHubs.length === 0
}
