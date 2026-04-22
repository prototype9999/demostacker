import type { Metadata } from 'next'
import './globals.css'
import Banner from '@/components/Banner'
import TabBar from '@/components/TabBar'
import { I18nProvider } from '@/components/I18nProvider'
import { ViewModeProvider } from '@/lib/view-mode-context'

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
        {/* Apply saved theme and language before first paint to avoid flash */}
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){var t=localStorage.getItem('demostacker_theme');if(t==='light')document.documentElement.classList.add('light');var l=localStorage.getItem('demostacker_language');if(l)document.documentElement.lang=l;})()`,
          }}
        />
      </head>
      <body className="min-h-screen bg-white font-sans">
        <I18nProvider>
          <ViewModeProvider>
            <Banner />
            <TabBar />
            <main className="h-[calc(100vh-84px)]">
              {children}
            </main>
          </ViewModeProvider>
        </I18nProvider>
      </body>
    </html>
  )
}
