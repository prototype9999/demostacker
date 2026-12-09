import type { Metadata } from 'next'

// Static English metadata — scrapers have no viewer language (see help/layout.tsx).
export const metadata: Metadata = {
  title: "Community Edition — DemoStacker",
  description: "Self-host DemoStacker for free. Apache-2.0 source, full studio, hubs, sharing and ROI calculator — run it on your own infrastructure.",
  openGraph: { title: "Community Edition — DemoStacker", description: "Self-host DemoStacker for free. Apache-2.0 source, full studio, hubs, sharing and ROI calculator — run it on your own infrastructure." },
}

export default function Layout({ children }: { children: React.ReactNode }) {
  return children
}
