import type { Metadata } from 'next'

// Static English metadata — scrapers have no viewer language (see help/layout.tsx).
export const metadata: Metadata = {
  title: "Checkout — DemoStacker",
  description: "Start your DemoStacker Cloud subscription.",
  robots: { index: false, follow: false },
  openGraph: { title: "Checkout — DemoStacker", description: "Start your DemoStacker Cloud subscription." },
}

export default function Layout({ children }: { children: React.ReactNode }) {
  return children
}
