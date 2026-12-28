'use client'

import { useEffect, useRef, useState } from 'react'

/**
 * In-app PDF viewer. A bare iframe often stays blank for storage URLs (content
 * disposition, missing plugins, cross-origin). pdf.js draws each page to canvas
 * so a hub PDF opens the same way offline and on a shared link.
 */
export default function PdfViewer({ url, title }: { url: string; title: string }) {
  const host = useRef<HTMLDivElement>(null)
  const [error, setError] = useState(false)

  useEffect(() => {
    let cancelled = false
    let destroy: (() => Promise<void>) | null = null
    setError(false)
    const el = host.current
    if (el) el.innerHTML = ''

    ;(async () => {
      try {
        const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs')
        if (cancelled) return
        pdfjs.GlobalWorkerOptions.workerSrc = '/pdf.worker.min.mjs'
        const task = pdfjs.getDocument({ url, withCredentials: false })
        destroy = () => task.destroy().catch(() => {})
        if (cancelled) {
          void destroy()
          return
        }
        const doc = await task.promise
        if (cancelled || !host.current) return
        for (let n = 1; n <= doc.numPages; n++) {
          const page = await doc.getPage(n)
          const base = page.getViewport({ scale: 1 })
          const width = Math.min(host.current.clientWidth || 800, 1100)
          const viewport = page.getViewport({ scale: width / base.width })
          const canvas = document.createElement('canvas')
          canvas.width = Math.round(viewport.width)
          canvas.height = Math.round(viewport.height)
          canvas.setAttribute('aria-label', `${title} — page ${n}`)
          canvas.style.width = '100%'
          canvas.style.height = 'auto'
          canvas.style.display = 'block'
          canvas.style.margin = '0 auto 12px'
          canvas.style.background = 'var(--panel)'
          const ctx = canvas.getContext('2d')
          if (!ctx) continue
          await page.render({ canvas, canvasContext: ctx, viewport }).promise
          if (cancelled || !host.current) return
          host.current.appendChild(canvas)
        }
      } catch {
        if (!cancelled) setError(true)
      }
    })()

    return () => {
      cancelled = true
      void destroy?.()
    }
  }, [url, title])

  return (
    <div className="absolute inset-0 overflow-auto" style={{ background: 'var(--panel-2)' }}>
      {error && (
        <iframe src={url} title={title} style={{ width: '100%', height: '100%', border: 'none', background: 'var(--panel)' }} />
      )}
      <div ref={host} style={{ padding: 12, display: error ? 'none' : 'block' }} />
    </div>
  )
}
