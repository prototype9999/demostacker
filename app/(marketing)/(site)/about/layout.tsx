import type { Metadata } from 'next'

// Static English metadata — scrapers have no viewer language (see help/layout.tsx).
export const metadata: Metadata = {
  title: "About — DemoStacker",
  description: "Why we built DemoStacker: an open-core demo enablement platform for the people who run the live customer conversation.",
  openGraph: { title: "About — DemoStacker", description: "Why we built DemoStacker: an open-core demo enablement platform for the people who run the live customer conversation." },
}

export default function Layout({ children }: { children: React.ReactNode }) {
  return children
}
