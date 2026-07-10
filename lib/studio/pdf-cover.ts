// First-page PDF cover extraction — the document analog of extractCoverBlob
// for videos. pdf.js is lazy-loaded so it only ships when a PDF is processed.

/** Render page 1 of a PDF blob to a downscaled JPEG cover. */
export async function extractPdfCoverBlob(
  blob: Blob,
  opts: { maxWidth?: number; quality?: number } = {},
): Promise<Blob> {
  const { maxWidth = 640, quality = 0.82 } = opts
  // Legacy build: the modern one targets bleeding-edge browsers only.
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs')
  // The worker is staged into /public by scripts/copy-pdf-worker.mjs
  // (predev/prebuild) — webpack cannot parse the worker bundle itself.
  pdfjs.GlobalWorkerOptions.workerSrc = '/pdf.worker.min.mjs'

  const task = pdfjs.getDocument({ data: await blob.arrayBuffer() })
  try {
    const doc = await task.promise
    const page = await doc.getPage(1)
    const base = page.getViewport({ scale: 1 })
    const viewport = page.getViewport({ scale: Math.min(2, maxWidth / base.width) })
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(viewport.width)
    canvas.height = Math.round(viewport.height)
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('canvas 2d context unavailable')
    ctx.fillStyle = '#fff'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    await page.render({ canvas, canvasContext: ctx, viewport }).promise
    return await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('toBlob failed'))), 'image/jpeg', quality)
    })
  } finally {
    await task.destroy().catch(() => {})
  }
}
