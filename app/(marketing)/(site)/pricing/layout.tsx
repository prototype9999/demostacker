import type { Metadata } from 'next'

// Static English metadata — scrapers have no viewer language (see help/layout.tsx).
export const metadata: Metadata = {
  title: "Pricing — DemoStacker",
  description: "Free, open-source Community Edition or fully hosted DemoStacker Cloud per seat. Compare plans and start in minutes.",
  openGraph: { title: "Pricing — DemoStacker", description: "Free, open-source Community Edition or fully hosted DemoStacker Cloud per seat. Compare plans and start in minutes." },
}

export default function Layout({ children }: { children: React.ReactNode }) {
  return children
}
