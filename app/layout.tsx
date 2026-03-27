import type { Metadata } from 'next'
import './globals.css'
import Banner from '@/components/Banner'
import TabBar from '@/components/TabBar'

export const metadata: Metadata = {
  title: 'Strategy DemoStacker',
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
            __html: `(function(){var t=localStorage.getItem('demostacker_theme');if(t==='light')document.documentElement.classList.add('light');})()`,
          }}
        />
      </head>
      <body className="min-h-screen bg-white font-sans">
        <Banner />
        <TabBar />
        <main className="h-[calc(100vh-84px)]">
          {children}
        </main>
      </body>
    </html>
  )
}
