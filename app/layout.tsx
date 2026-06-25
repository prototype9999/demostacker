import type { Metadata, Viewport } from 'next'
import { Analytics } from '@vercel/analytics/react'
import './globals.css'

export const metadata: Metadata = {
  title: 'DemoStacker',
  description: 'The all-in-one demo hub for sales teams',
  icons: {
    icon: '/favicon.png',
    apple: '/favicon.png',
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
      </head>
      <body className="min-h-screen font-sans">
        {children}
        <Analytics />
      </body>
    </html>
  )
}
