import type { Metadata, Viewport } from 'next'
import { Analytics } from '@vercel/analytics/react'
import PluginsBootstrap from '@/components/PluginsBootstrap'
import './globals.css'

const TITLE = 'DemoStacker'
const DESCRIPTION = 'The all-in-one demo hub for sales teams'
// 2x-resolution card rendered from scripts/og-card.html (see comment there).
const OG_IMAGE = {
  url: '/og-image.png',
  width: 2400,
  height: 1260,
  alt: 'DemoStacker — The all-in-one demo hub for sales teams',
}

export const metadata: Metadata = {
  // Link scrapers (Teams, Slack, LinkedIn…) need absolute URLs in og: tags.
  metadataBase: new URL('https://www.demostacker.com'),
  title: TITLE,
  description: DESCRIPTION,
  icons: {
    icon: '/favicon.png',
    apple: '/favicon.png',
  },
  openGraph: {
    type: 'website',
    siteName: 'DemoStacker',
    title: TITLE,
    description: DESCRIPTION,
    url: '/',
    images: [OG_IMAGE],
  },
  twitter: {
    card: 'summary_large_image',
    title: TITLE,
    description: DESCRIPTION,
    images: [OG_IMAGE.url],
  },
}

// Desktop-first app, but ensure phones scale correctly and respect the safe-area
// (notch) insets rather than rendering at a zoomed-out desktop width.
export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="en">
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){var t=localStorage.getItem('demostacker_theme');if(t!=='dark')document.documentElement.classList.add('light');var l=localStorage.getItem('demostacker_language');if(l)document.documentElement.lang=l;})()`,
          }}
        />
        <script
          dangerouslySetInnerHTML={{
            // Password-recovery links fall back to the Site URL (root) when /reset/
            // isn't in Supabase's redirect allow-list. Forward them to /reset/ before
            // any JS loads, carrying the token hash, so the /reset page can complete
            // the flow. No-op on every normal page load.
            __html: `(function(){try{var h=location.hash;if(h&&h.indexOf('type=recovery')!==-1&&location.pathname.replace(/\\/$/,'')!=='/reset'){location.replace('/reset/'+h);}}catch(e){}})()`,
          }}
        />
      </head>
      <body className="min-h-screen font-sans">
        <PluginsBootstrap />
        {children}
        <Analytics />
      </body>
    </html>
  )
}
