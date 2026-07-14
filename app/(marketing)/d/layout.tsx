import type { Metadata } from 'next'

// Same idea as app/(marketing)/s/layout.tsx: recipient-facing unfurl copy for
// direct demo links, generic because the static export can't know the demo's
// title, and English-only because scrapers have no viewer language.
const TITLE = 'Watch this interactive demo'
const DESCRIPTION =
  'Open the link to play the interactive demo in your browser — shared via DemoStacker.'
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

export default function DemoShareLayout({ children }: { children: React.ReactNode }) {
  return children
}
