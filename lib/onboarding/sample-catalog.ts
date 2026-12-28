import type { DemoStep, DemoWithSteps } from '@/lib/studio/types'
import type { HubContent, HubItem } from '@/lib/studio/hub-types'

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
      buttonLabel: 'Start',
    },
    outro: extra?.outro ?? {
      enabled: true,
      title: 'You have the idea',
      body: 'Copy the template or start a demo of your own from Studio.',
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
export function gettingStartedDemo(): DemoWithSteps {
  const steps = [
    step('gs-1', 0, '/onboarding/getting-started/01-capture.jpg', 'Capture a Standard demo', 'Record the screen, or upload a video or screenshots. DemoStacker turns them into a guided walkthrough.', CLIP),
    step('gs-2', 1, '/onboarding/getting-started/02-editor.jpg', 'Edit the story', 'Add titles, captions and highlights on each screen. Name the demo so teammates can find it later.', CLIP),
    step('gs-3', 2, '/onboarding/getting-started/03-preview.jpg', 'Preview before you share', 'Play the demo the way a buyer will see it. Publish it before you add it to a hub.', CLIP),
    step('gs-4', 3, '/onboarding/getting-started/04-video-mix.jpg', 'Or build a Video Mix', 'Cut clips on a timeline when a produced video tells the story better than still screens.', CLIP),
    step('gs-5', 4, '/onboarding/getting-started/05-content.jpg', 'Collect content in a hub', 'A hub groups demos, videos and files into topics for one conversation.', CLIP),
    step('gs-6', 5, '/onboarding/getting-started/06-hub-brand.jpg', 'Brand the hub', 'Set the logo, colours and page copy. Live means the hub is ready to present; Draft keeps it private to you.', CLIP),
    step('gs-7', 6, '/onboarding/getting-started/07-analytics.jpg', 'See what landed', 'After you share, Analytics shows opens, watch time and which items people actually used.', CLIP),
  ]
  return demoShell(
    SAMPLE_IDS.gettingStarted,
    'Getting started with DemoStacker',
    'A short tour of capturing a demo, building a hub and reading engagement.',
    'standard',
    steps,
  )
}

/** Silent explainer with burned-in captions, packaged as a Video Mix demo. */
export function explainerDemo(): DemoWithSteps {
  const src = '/onboarding/explainer.mp4'
  const steps: DemoStep[] = [
    {
      id: 'ex-1',
      position: 0,
      image_url: '/onboarding/getting-started/01-capture.jpg',
      image_width: CLIP.w,
      image_height: CLIP.h,
      title: 'DemoStacker in about 90 seconds',
      caption: 'Create a demo, mix a video, build a hub, present it, then read the analytics.',
      hotspots: [],
      media_kind: 'clip',
      clip: { src, in: 0, out: 89, muted: true },
    },
  ]
  return demoShell(
    SAMPLE_IDS.explainer,
    'DemoStacker explainer',
    'A silent walkthrough with captions. Use it as a reference, or drop it into a hub.',
    'video',
    steps,
    {
      assets: [{ id: 'explainer-src', url: src, name: 'DemoStacker explainer', duration: 89, width: 1200, height: 710 }],
    },
  )
}

/** Fictional Lumen Analytics product tour the user can copy and edit. */
export function lumenTemplateDemo(): DemoWithSteps {
  const screens: [string, string, string][] = [
    ['/onboarding/lumen/01-overview.png', 'Overview', 'Open on the Q4 snapshot: revenue, customers, retention and pipeline.'],
    ['/onboarding/lumen/02-revenue.png', 'Revenue', 'Show how revenue moved through the year, then break it down by region.'],
    ['/onboarding/lumen/03-pipeline.png', 'Pipeline', 'Walk through open opportunities and the stages that need attention.'],
    ['/onboarding/lumen/04-retention.png', 'Retention', 'Net retention is the number a buyer will ask about. Put it on screen.'],
    ['/onboarding/lumen/05-report-builder.png', 'Report builder', 'Build a board pack from the same metrics without leaving the product.'],
    ['/onboarding/lumen/06-alerts.png', 'Alerts', 'Close on the alerts a revenue team would actually watch.'],
  ]
  const steps = screens.map(([image, title, caption], i) =>
    step(`lm-${i + 1}`, i, image, title, caption, LUMEN),
  )
  return demoShell(
    SAMPLE_IDS.lumenTemplate,
    'Lumen Analytics product tour',
    'A sample Standard demo for a fictional analytics product. Copy it, then edit the copy — this original stays as it is.',
    'standard',
    steps,
    {
      tags: [SAMPLE_TAG, TEMPLATE_TAG],
      intro: {
        enabled: true,
        eyebrow: 'Lumen Analytics',
        title: 'Welcome to Lumen Analytics',
        body: 'See revenue, pipeline and retention in one place.',
        buttonLabel: 'Start the tour',
        logoUrl: '/onboarding/lumen-logo.png',
      },
    },
  )
}

export function bundledSampleDemo(id: string): DemoWithSteps | null {
  if (id === SAMPLE_IDS.gettingStarted) return gettingStartedDemo()
  if (id === SAMPLE_IDS.explainer) return explainerDemo()
  if (id === SAMPLE_IDS.lumenTemplate) return lumenTemplateDemo()
  return null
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

export function sampleHubContent(gettingStartedUrl: string): HubContent {
  const items: { topic: string; videos: HubItem[] }[] = [
    {
      topic: 'Start here',
      videos: [
        {
          id: 'sample-gs',
          title: 'Getting started with DemoStacker',
          url: gettingStartedUrl,
          content_type: 'embed',
          source: 'demo',
          thumbnail_url: '/onboarding/getting-started/01-capture.jpg',
          meta: 'Interactive demo',
        },
        {
          id: 'sample-explainer',
          title: 'DemoStacker explainer',
          url: '/onboarding/explainer.mp4',
          content_type: 'video',
          source: 'external',
          thumbnail_url: '/onboarding/getting-started/01-capture.jpg',
          meta: '1:29',
        },
      ],
    },
    {
      topic: 'Leave-behind',
      videos: [
        {
          id: 'sample-pdf',
          title: 'Lumen Analytics product brief',
          url: '/onboarding/lumen-analytics-product-brief.pdf',
          content_type: 'pdf',
          source: 'external',
        },
        {
          id: 'sample-screen',
          title: 'Lumen Analytics overview',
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
