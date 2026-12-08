import type { Metadata } from 'next'

// Static English metadata — scrapers have no viewer language (see help/layout.tsx).
export const metadata: Metadata = {
  title: "Features — DemoStacker",
  description: "Build interactive demos, present them live or at the booth, share trackable links and model ROI — every DemoStacker feature in one place.",
  openGraph: { title: "Features — DemoStacker", description: "Build interactive demos, present them live or at the booth, share trackable links and model ROI — every DemoStacker feature in one place." },
}

export default function Layout({ children }: { children: React.ReactNode }) {
  return children
}
