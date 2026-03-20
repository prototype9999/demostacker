import type { Metadata } from 'next'
import './globals.css'
import Banner from '@/components/Banner'

export const metadata: Metadata = {
  title: 'Strategy Demo Hub',
  description: 'Interactive demo hub for Strategy AI agents',
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="en">
      <head>
        {/* Apply saved theme before first paint to avoid flash */}
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){var t=localStorage.getItem('demohub_theme');if(t==='light')document.documentElement.classList.add('light');})()`,
          }}
        />
      </head>
      <body className="h-screen overflow-hidden bg-white font-sans">
        <Banner />
        <main className="h-[calc(100vh-48px)] overflow-hidden">
          {children}
        </main>
      </body>
    </html>
  )
}
