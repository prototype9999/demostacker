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
      <body className="h-screen overflow-hidden bg-white font-sans">
        <Banner />
        <main className="h-[calc(100vh-48px)] overflow-hidden">
          {children}
        </main>
      </body>
    </html>
  )
}
