import type { Metadata } from 'next'

// Static English metadata — scrapers have no viewer language (see help/layout.tsx).
export const metadata: Metadata = {
  title: "What's New — DemoStacker",
  description: "Release notes for DemoStacker — new features and major enhancements, newest first.",
  openGraph: { title: "What's New — DemoStacker", description: "Release notes for DemoStacker — new features and major enhancements, newest first." },
}

export default function Layout({ children }: { children: React.ReactNode }) {
  return children
}
