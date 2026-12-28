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

async function persistDemo(
  client: SupabaseClient,
  user: User,
  source: DemoWithSteps,
): Promise<DemoListItem> {
  const created = await createDemo(client, user, source.title, source.demo_type)
  // Tag immediately so a later failure cannot leave an untagged starter demo
  // that the next seed attempt would treat as ordinary user content.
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
    const hub = await createHub(null, null, {
      name: sampleHubName(t),
      layout: 'stack',
      boothEnabled: false,
      organizationId: null,
    })
    await updateHub(null, null, hub.id, {
      content: sampleHubContent(samplePlayUrl(SAMPLE_IDS.gettingStarted), t),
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

  // Do not treat a failed list as an empty workspace — that would seed samples
  // over an existing account when the network or API is briefly unavailable.
  const existing = await listDemos(client, user)
  const hubs = await listOwnHubs(client, user)
  const t = sampleT()
  let gs = existing.find((d) => d.tags?.includes(SAMPLE_TAG) && d.demo_type === 'standard' && !d.tags?.includes(TEMPLATE_TAG))
  let ex = existing.find((d) => d.demo_type === 'video' && isSampleDemo(d.tags))
  let tm = existing.find((d) => d.tags?.includes(TEMPLATE_TAG))
  let hub = hubs.find((h) => isSampleHub(h))

  if (!gs) gs = await persistDemo(client, user, gettingStartedDemo(t))
  if (!ex) ex = await persistDemo(client, user, explainerDemo(t))
  if (!tm) tm = await persistDemo(client, user, lumenTemplateDemo(t))
  if (!hub) {
    hub = await createHub(client, user, {
      name: sampleHubName(t),
      layout: 'stack',
      boothEnabled: false,
      organizationId,
    })
    await updateHub(client, user, hub.id, {
      content: sampleHubContent(samplePlayUrl(SAMPLE_IDS.gettingStarted, gs.share_token), t),
      page: { sampleKey: SAMPLE_HUB_KEY },
      brand: { stack_items: 'nested' },
    })
  }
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
      id = listed.find((d) => d.tags?.includes(TEMPLATE_TAG))?.id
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
