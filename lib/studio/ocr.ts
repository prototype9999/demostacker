// Client-side OCR for Clone Mode's "Auto-detect text" auto-overlay.
//
// Runs tesseract.js (lazy-loaded, no AI / no server) over a step's screenshot to
// find text regions — typically buttons, menu items and links — and turns them
// into pre-placed hotspots the author can keep, re-target or delete. OCR is
// imperfect, so every result stays hand-adjustable on the canvas.

import type { StepElement } from './types'

const clamp01 = (v: number) => Math.min(Math.max(v, 0), 1)

/** A detected text region, normalized to 0..1 relative to the image. */
export interface OcrRegion {
  text: string
  x: number
  y: number
  w: number
  h: number
  confidence: number
}

// Drop noise: ignore low-confidence reads and slivers too small to click, and
// cap the count so a text-dense page doesn't bury the canvas in hotspots.
const MIN_CONFIDENCE = 60
const MIN_W = 0.02
const MIN_H = 0.012
const MAX_REGIONS = 40

/** Natural pixel size of an image, used to normalize OCR pixel boxes to 0..1. */
function imageSize(url: string): Promise<{ w: number; h: number }> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.onload = () => resolve({ w: img.naturalWidth, h: img.naturalHeight })
    img.onerror = () => reject(new Error('Could not load image for OCR'))
    img.src = url
  })
}

type OcrLine = { text: string; confidence: number; bbox: { x0: number; y0: number; x1: number; y1: number } }

/** Run OCR on an image URL and return detected line regions (normalized 0..1). */
export async function detectTextRegions(imageUrl: string): Promise<OcrRegion[]> {
  const { createWorker } = await import('tesseract.js')
  const dims = await imageSize(imageUrl)
  if (!dims.w || !dims.h) return []
  const worker = await createWorker('eng')
  try {
    const { data } = await worker.recognize(imageUrl)
    const lines = ((data as unknown as { lines?: OcrLine[] }).lines ?? [])
    const regions: OcrRegion[] = []
    for (const ln of lines) {
      const text = (ln.text ?? '').trim()
      if (!text || ln.confidence < MIN_CONFIDENCE) continue
      const { x0, y0, x1, y1 } = ln.bbox
      const w = (x1 - x0) / dims.w
      const h = (y1 - y0) / dims.h
      if (w < MIN_W || h < MIN_H) continue
      regions.push({ text, confidence: ln.confidence, x: clamp01(x0 / dims.w), y: clamp01(y0 / dims.h), w: clamp01(w), h: clamp01(h) })
    }
    // Highest-confidence regions first, then cap.
    regions.sort((a, b) => b.confidence - a.confidence)
    return regions.slice(0, MAX_REGIONS)
  } finally {
    await worker.terminate()
  }
}

/** Convert detected regions into hotspot elements ready to drop on a step. */
export function regionsToHotspots(regions: OcrRegion[]): StepElement[] {
  return regions.map((r) => ({
    id: crypto.randomUUID(),
    type: 'hotspot' as const,
    x: r.x,
    y: r.y,
    w: r.w,
    h: r.h,
    label: r.text.length > 40 ? `${r.text.slice(0, 40)}…` : r.text,
    color: '#FA7A05',
  }))
}
