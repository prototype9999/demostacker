// Screenshot capture — the bulletproof fallback for apps the HTML replica can't
// reproduce (heavy SPAs like MicroStrategy that serve assets dynamically). A
// screenshot is a raster of exactly what's on screen, so it never depends on
// re-fetching resources.
//
// chrome.tabs.captureVisibleTab only grabs the visible viewport, so for a full
// page we scroll band-by-band and stitch the bands onto one canvas. The result is
// modelled as a normal replica screen whose HTML is a minimal full-bleed <img>
// document — so it flows through the exact same upload → store → render → instrument
// pipeline as an HTML replica, with no schema or editor-storage changes.

import { MAX_SCREEN_BYTES } from './serialiser.js'

// captureVisibleTab is rate-limited (~2/sec); pace bands to stay under it and to
// let lazy content paint. Cap the band count so a very long page can't run away.
const BAND_DELAY_MS = 350
const MAX_BANDS = 20
const JPEG_QUALITY = 0.85

export async function captureScreenshotScreen(label) {
  const dpr = window.devicePixelRatio || 1
  const viewportH = window.innerHeight
  const viewportW = window.innerWidth
  const docEl = document.scrollingElement || document.documentElement
  const startY = docEl.scrollTop

  // Total scrollable height, bounded to what we can actually stitch.
  const fullH = Math.max(docEl.scrollHeight, viewportH)
  const bandCount = Math.min(MAX_BANDS, Math.ceil(fullH / viewportH))

  const canvas = document.createElement('canvas')
  canvas.width = Math.round(viewportW * dpr)
  canvas.height = Math.round(Math.min(fullH, bandCount * viewportH) * dpr)
  const ctx = canvas.getContext('2d')

  let captured = 0
  for (let i = 0; i < bandCount; i++) {
    const targetY = i === bandCount - 1 ? Math.max(0, fullH - viewportH) : i * viewportH
    docEl.scrollTop = targetY
    await raf()
    await delay(BAND_DELAY_MS)

    const dataUrl = await requestShot()
    if (!dataUrl) break // background failed / rate-limited — stitch what we have
    const bmp = await loadImage(dataUrl)
    // Draw at the *actual* scroll position so the final (possibly overlapping)
    // band overwrites cleanly.
    ctx.drawImage(bmp, 0, Math.round(docEl.scrollTop * dpr))
    captured++
  }

  docEl.scrollTop = startY

  if (!captured) throw new Error('Screenshot capture failed')

  const img = canvas.toDataURL('image/jpeg', JPEG_QUALITY)
  const html = buildScreenshotHtml(img)

  const bytes = new Blob([html]).size
  if (bytes > MAX_SCREEN_BYTES) {
    throw new Error(`Screenshot too large (${Math.round(bytes / (1024 * 1024))} MB).`)
  }

  return {
    id: `screen-${Date.now()}`,
    label,
    html,
    capturedAt: new Date().toISOString(),
    baseUrl: location.href,
  }
}

// Ask the background worker for a visible-tab screenshot (the tabs API isn't
// reachable from a content script). Resolves to a data URL or null on failure.
function requestShot() {
  return new Promise((resolve) => {
    chrome.runtime.sendMessage({ type: 'CAPTURE_SCREENSHOT' }, (resp) => {
      if (chrome.runtime.lastError || !resp?.ok) resolve(null)
      else resolve(resp.dataUrl)
    })
  })
}

// A self-contained document that displays the screenshot full-width. The
// data-replica-kind marker lets the editor tailor its hints (text editing is
// unavailable on an image, but mask/guide overlays still work).
function buildScreenshotHtml(dataUrl) {
  return (
    '<!DOCTYPE html>\n' +
    '<html lang="en" data-replica-kind="screenshot">' +
    '<head><meta charset="utf-8">' +
    '<style>html,body{margin:0;padding:0;background:#fff}' +
    'img{display:block;width:100%;height:auto}</style></head>' +
    `<body><img src="${dataUrl}" alt="Captured screen"></body></html>`
  )
}

function raf() {
  return new Promise((r) => requestAnimationFrame(() => r()))
}
function delay(ms) {
  return new Promise((r) => setTimeout(r, ms))
}
function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = reject
    img.src = src
  })
}
