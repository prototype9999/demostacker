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
    const el = host.current
    if (!el) return
    el.innerHTML = ''
    setError(false)

    ;(async () => {
      try {
        const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs')
        pdfjs.GlobalWorkerOptions.workerSrc = '/pdf.worker.min.mjs'
        const task = pdfjs.getDocument({ url, withCredentials: false })
        const doc = await task.promise
        if (cancelled) {
          await task.destroy().catch(() => {})
          return
        }
        for (let n = 1; n <= doc.numPages; n++) {
          const page = await doc.getPage(n)
          const base = page.getViewport({ scale: 1 })
          const width = Math.min(el.clientWidth || 800, 1100)
          const viewport = page.getViewport({ scale: width / base.width })
          const canvas = document.createElement('canvas')
          canvas.width = Math.round(viewport.width)
          canvas.height = Math.round(viewport.height)
          canvas.setAttribute('aria-label', `${title} — page ${n}`)
          canvas.style.width = '100%'
          canvas.style.height = 'auto'
          canvas.style.display = 'block'
          canvas.style.margin = '0 auto 12px'
          canvas.style.background = '#fff'
          const ctx = canvas.getContext('2d')
          if (!ctx) continue
          await page.render({ canvas, canvasContext: ctx, viewport }).promise
          if (cancelled) return
          el.appendChild(canvas)
        }
        await task.destroy().catch(() => {})
      } catch {
        if (!cancelled) setError(true)
      }
    })()

    return () => {
      cancelled = true
    }
  }, [url, title])

  if (error) {
    return (
      <div className="absolute inset-0">
        <iframe src={url} title={title} style={{ width: '100%', height: '100%', border: 'none', background: '#fff' }} />
      </div>
    )
  }

  return (
    <div className="absolute inset-0 overflow-auto" style={{ background: 'var(--panel-2)' }}>
      <div ref={host} style={{ padding: 12 }} />
    </div>
  )
}
