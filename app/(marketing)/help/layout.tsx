import type { Metadata } from 'next'

// Static, English-only metadata (scrapers have no viewer language) — same
// approach as the s/ and d/ share-route layouts.
const TITLE = 'Help Center'
const DESCRIPTION =
  'Learn how to build, present, share and measure demo content with DemoStacker — guides for creators, presenters and org admins.'
const OG_IMAGE = {
  url: '/og-image.png',
  width: 2400,
  height: 1260,
  alt: 'DemoStacker — The all-in-one demo hub for sales teams',
}

export const metadata: Metadata = {
  title: `${TITLE} — DemoStacker`,
  description: DESCRIPTION,
  openGraph: {
    type: 'website',
    siteName: 'DemoStacker',
    title: TITLE,
    description: DESCRIPTION,
    images: [OG_IMAGE],
  },
  twitter: {
    card: 'summary_large_image',
    title: TITLE,
    description: DESCRIPTION,
    images: [OG_IMAGE.url],
  },
}

export default function HelpLayout({ children }: { children: React.ReactNode }) {
  return children
}
