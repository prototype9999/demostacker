import type { DemoStep, DemoWithSteps } from '@/lib/studio/types'
import type { HubContent, HubItem } from '@/lib/studio/hub-types'

export type SampleText = (key: string) => string

const EN: Record<string, string> = {
  hubName: 'Sample hub — Lumen Analytics',
  topicStart: 'Start here',
  topicLeave: 'Leave-behind',
  tourTitle: 'Getting started with DemoStacker',
  tourDesc: 'A short tour of capturing a demo, building a hub and reading engagement.',
  tourOutroTitle: 'You have the idea',
  tourOutroBody: 'Copy the template or start a demo of your own from Studio.',
  start: 'Start',
  gs1Title: 'Capture a Standard demo',
  gs1Cap: 'Record the screen, or upload a video or screenshots. DemoStacker turns them into a guided walkthrough.',
  gs2Title: 'Edit the story',
  gs2Cap: 'Add titles, captions and highlights on each screen. Name the demo so teammates can find it later.',
  gs3Title: 'Preview before you share',
  gs3Cap: 'Play the demo the way a buyer will see it. Publish it before you add it to a hub.',
  gs4Title: 'Or build a Video Mix',
  gs4Cap: 'Cut clips on a timeline when a produced video tells the story better than still screens.',
  gs5Title: 'Collect content in a hub',
  gs5Cap: 'A hub groups demos, videos and files into topics for one conversation.',
  gs6Title: 'Brand the hub',
  gs6Cap: 'Set the logo, colours and page copy. Live means the hub is ready to present. Draft keeps it private to you.',
  gs7Title: 'See what landed',
  gs7Cap: 'After you share, Analytics shows opens, watch time and which items people actually used.',
  videoTitle: 'DemoStacker explainer',
  videoDesc: 'A short walkthrough you can keep as a reference or add to a hub.',
  videoStepTitle: 'DemoStacker in about 90 seconds',
  videoStepCap: 'Create a demo, mix a video, build a hub, present it, then read the analytics.',
  templateTitle: 'Lumen Analytics product tour',
  templateDesc: 'A sample product tour. Copy it, then edit the copy. This original stays as it is.',
  templateIntroTitle: 'Welcome to Lumen Analytics',
  templateIntroBody: 'See revenue, pipeline and retention in one place.',
  templateStart: 'Start the tour',
  lm1Title: 'Overview',
  lm1Cap: 'Open on the Q4 snapshot: revenue, customers, retention and pipeline.',
  lm2Title: 'Revenue',
  lm2Cap: 'Show how revenue moved through the year, then break it down by region.',
  lm3Title: 'Pipeline',
  lm3Cap: 'Walk through open opportunities and the stages that need attention.',
  lm4Title: 'Retention',
  lm4Cap: 'Net retention is the number a buyer will ask about. Put it on screen.',
  lm5Title: 'Report builder',
  lm5Cap: 'Build a board pack from the same metrics without leaving the product.',
  lm6Title: 'Alerts',
  lm6Cap: 'Close on the alerts a revenue team would actually watch.',
  itemTour: 'Getting started with DemoStacker',
  itemVideo: 'DemoStacker explainer',
  itemPdf: 'Lumen Analytics product brief',
  itemScreen: 'Lumen Analytics overview',
  metaDemo: 'Interactive demo',
}

function tx(t: SampleText | undefined, key: string): string {
  if (!t) return EN[key] ?? key
  const value = t(`sampleContent.${key}`)
  return !value || value === `sampleContent.${key}` ? (EN[key] ?? key) : value
}

/** Tag stored on seeded demos so lists, checklists and analytics can ignore them. */
export const SAMPLE_TAG = 'demostacker-sample'
/** Extra tag on the Lumen template so the original stays identifiable after copies. */
export const TEMPLATE_TAG = 'demostacker-template'
/** Marker written into hub.page so a sample hub can be recognised without a migration. */
export const SAMPLE_HUB_KEY = 'onboarding-sample-hub'

export const SAMPLE_IDS = {
  gettingStarted: 'getting-started',
  explainer: 'explainer',
  lumenTemplate: 'lumen-template',
} as const

export type SampleDemoId = (typeof SAMPLE_IDS)[keyof typeof SAMPLE_IDS]

const NOW = '2026-12-28T00:00:00.000Z'

function step(
  id: string,
  position: number,
  image: string,
  title: string,
  caption: string,
  size: { w: number; h: number },
): DemoStep {
  return {
    id,
    position,
    image_url: image,
    image_width: size.w,
    image_height: size.h,
    title,
    caption,
    hotspots: [],
  }
}

function demoShell(
  id: string,
  title: string,
  description: string,
  demo_type: DemoWithSteps['demo_type'],
  steps: DemoStep[],
  extra?: Partial<DemoWithSteps>,
  t?: SampleText,
): DemoWithSteps {
  return {
    id,
    user_id: 'sample',
    title,
    description,
    demo_type,
    status: 'published',
    share_token: `sample-${id}`,
    sections: [],
    tags: extra?.tags ?? [SAMPLE_TAG],
    autoplay: true,
    intro: extra?.intro ?? {
      enabled: true,
      eyebrow: 'DemoStacker',
      title,
      body: description,
      buttonLabel: tx(t, 'start'),
    },
    outro: extra?.outro ?? {
      enabled: true,
      title: tx(t, 'tourOutroTitle'),
      body: tx(t, 'tourOutroBody'),
    },
    assets: extra?.assets,
    created_at: NOW,
    updated_at: NOW,
    steps,
    ...extra,
  }
}

const CLIP = { w: 1200, h: 646 }
const LUMEN = { w: 1600, h: 900 }

/** Interactive walkthrough of DemoStacker itself, built from product screenshots. */
export function gettingStartedDemo(t?: SampleText): DemoWithSteps {
  const steps = [
    step('gs-1', 0, '/onboarding/getting-started/01-capture.jpg', tx(t, 'gs1Title'), tx(t, 'gs1Cap'), CLIP),
    step('gs-2', 1, '/onboarding/getting-started/02-editor.jpg', tx(t, 'gs2Title'), tx(t, 'gs2Cap'), CLIP),
    step('gs-3', 2, '/onboarding/getting-started/03-preview.jpg', tx(t, 'gs3Title'), tx(t, 'gs3Cap'), CLIP),
    step('gs-4', 3, '/onboarding/getting-started/04-video-mix.jpg', tx(t, 'gs4Title'), tx(t, 'gs4Cap'), CLIP),
    step('gs-5', 4, '/onboarding/getting-started/05-content.jpg', tx(t, 'gs5Title'), tx(t, 'gs5Cap'), CLIP),
    step('gs-6', 5, '/onboarding/getting-started/06-hub-brand.jpg', tx(t, 'gs6Title'), tx(t, 'gs6Cap'), CLIP),
    step('gs-7', 6, '/onboarding/getting-started/07-analytics.jpg', tx(t, 'gs7Title'), tx(t, 'gs7Cap'), CLIP),
  ]
  const title = tx(t, 'tourTitle')
  const description = tx(t, 'tourDesc')
  return demoShell(
    SAMPLE_IDS.gettingStarted,
    title,
    description,
    'standard',
    steps,
    {
      intro: { enabled: true, eyebrow: 'DemoStacker', title, body: description, buttonLabel: tx(t, 'start') },
      outro: { enabled: true, title: tx(t, 'tourOutroTitle'), body: tx(t, 'tourOutroBody') },
    },
    t,
  )
}

/** Silent explainer with burned-in captions, packaged as a Video Mix demo. */
export function explainerDemo(t?: SampleText): DemoWithSteps {
  const src = '/onboarding/explainer.mp4'
  const steps: DemoStep[] = [
    {
      id: 'ex-1',
      position: 0,
      image_url: '/onboarding/getting-started/01-capture.jpg',
      image_width: CLIP.w,
      image_height: CLIP.h,
      title: tx(t, 'videoStepTitle'),
      caption: tx(t, 'videoStepCap'),
      hotspots: [],
      media_kind: 'clip',
      clip: { src, in: 0, out: 89, muted: true },
    },
  ]
  return demoShell(
    SAMPLE_IDS.explainer,
    tx(t, 'videoTitle'),
    tx(t, 'videoDesc'),
    'video',
    steps,
    {
      assets: [{ id: 'explainer-src', url: src, name: tx(t, 'videoTitle'), duration: 89, width: 1200, height: 710 }],
    },
    t,
  )
}

/** Fictional Lumen Analytics product tour the user can copy and edit. */
export function lumenTemplateDemo(t?: SampleText): DemoWithSteps {
  const screens: [string, string, string][] = [
    ['/onboarding/lumen/01-overview.png', tx(t, 'lm1Title'), tx(t, 'lm1Cap')],
    ['/onboarding/lumen/02-revenue.png', tx(t, 'lm2Title'), tx(t, 'lm2Cap')],
    ['/onboarding/lumen/03-pipeline.png', tx(t, 'lm3Title'), tx(t, 'lm3Cap')],
    ['/onboarding/lumen/04-retention.png', tx(t, 'lm4Title'), tx(t, 'lm4Cap')],
    ['/onboarding/lumen/05-report-builder.png', tx(t, 'lm5Title'), tx(t, 'lm5Cap')],
    ['/onboarding/lumen/06-alerts.png', tx(t, 'lm6Title'), tx(t, 'lm6Cap')],
  ]
  const steps = screens.map(([image, title, caption], i) =>
    step(`lm-${i + 1}`, i, image, title, caption, LUMEN),
  )
  return demoShell(
    SAMPLE_IDS.lumenTemplate,
    tx(t, 'templateTitle'),
    tx(t, 'templateDesc'),
    'standard',
    steps,
    {
      tags: [SAMPLE_TAG, TEMPLATE_TAG],
      intro: {
        enabled: true,
        eyebrow: 'Lumen Analytics',
        title: tx(t, 'templateIntroTitle'),
        body: tx(t, 'templateIntroBody'),
        buttonLabel: tx(t, 'templateStart'),
        logoUrl: '/onboarding/lumen-logo.png',
      },
    },
    t,
  )
}

export function bundledSampleDemo(id: string, t?: SampleText): DemoWithSteps | null {
  if (id === SAMPLE_IDS.gettingStarted) return gettingStartedDemo(t)
  if (id === SAMPLE_IDS.explainer) return explainerDemo(t)
  if (id === SAMPLE_IDS.lumenTemplate) return lumenTemplateDemo(t)
  return null
}

export function sampleHubName(t?: SampleText): string {
  return tx(t, 'hubName')
}

export function isSampleDemo(tags: string[] | undefined | null): boolean {
  return !!tags?.includes(SAMPLE_TAG)
}

export function isTemplateDemo(tags: string[] | undefined | null): boolean {
  return !!tags?.includes(TEMPLATE_TAG)
}

export function samplePlayUrl(id: SampleDemoId, token?: string | null): string {
  if (token && !token.startsWith('sample-')) return `/d/?token=${encodeURIComponent(token)}`
  return `/d/?sample=${encodeURIComponent(id)}`
}

export function sampleHubContent(gettingStartedUrl: string, t?: SampleText): HubContent {
  const items: { topic: string; videos: HubItem[] }[] = [
    {
      topic: tx(t, 'topicStart'),
      videos: [
        {
          id: 'sample-gs',
          title: tx(t, 'itemTour'),
          url: gettingStartedUrl,
          content_type: 'embed',
          source: 'demo',
          thumbnail_url: '/onboarding/getting-started/01-capture.jpg',
          meta: tx(t, 'metaDemo'),
        },
        {
          id: 'sample-explainer',
          title: tx(t, 'itemVideo'),
          url: '/onboarding/explainer.mp4',
          content_type: 'video',
          source: 'external',
          thumbnail_url: '/onboarding/getting-started/01-capture.jpg',
          meta: '1:29',
        },
      ],
    },
    {
      topic: tx(t, 'topicLeave'),
      videos: [
        {
          id: 'sample-pdf',
          title: tx(t, 'itemPdf'),
          url: '/onboarding/lumen-analytics-product-brief.pdf',
          content_type: 'pdf',
          source: 'external',
        },
        {
          id: 'sample-screen',
          title: tx(t, 'itemScreen'),
          url: '/onboarding/lumen/01-overview.png',
          content_type: 'image',
          source: 'external',
        },
      ],
    },
  ]
  return {
    topics: items.map((t, i) => ({ id: `sample-topic-${i + 1}`, name: t.topic, videos: t.videos })),
  }
}
