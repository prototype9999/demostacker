import type { Metadata } from 'next'
import './globals.css'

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
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){var t=localStorage.getItem('demostacker_theme');if(t==='light')document.documentElement.classList.add('light');var l=localStorage.getItem('demostacker_language');if(l)document.documentElement.lang=l;})()`,
          }}
        />
      </head>
      <body className="min-h-screen font-sans">
        {children}
      </body>
    </html>
  )
}
