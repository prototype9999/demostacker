import type { Metadata } from 'next'

// Share links get pasted into Teams/Slack/email, whose scrapers only see this
// route's static <head> (no JS runs), so the unfurl copy is written for the
// link's recipient. The static export can't know the shared item's own title,
// so it stays deliberately generic. Scrapers also don't send an Accept-Language
// that maps to the viewer, so this copy ships in English only.
const TITLE = 'A demo has been shared with you'
const DESCRIPTION =
  'Open the link to explore interactive demos, videos, and resources in your browser — shared via DemoStacker.'
const OG_IMAGE = {
  url: '/og-image.png',
  width: 2400,
  height: 1260,
  alt: 'DemoStacker — The all-in-one demo hub for sales teams',
}

export const metadata: Metadata = {
  title: `${TITLE} — DemoStacker`,
  description: DESCRIPTION,
  // openGraph/twitter don't deep-merge with the root layout's, so each block
  // is respecified in full here.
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

export default function ShareLayout({ children }: { children: React.ReactNode }) {
  return children
}
