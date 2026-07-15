// Full-page screenshot capture — the capture path for every non-Sandbox demo
// type (Standard, Video Mix, and existing Clone Mode demos).
//
// chrome.tabs.captureVisibleTab only grabs the visible viewport, so for a full
// page we scroll band-by-band and stitch the bands onto one canvas at the
// device pixel ratio (crisp on HiDPI screens). The result is a single PNG that
// becomes one `demo_steps` row in DemoStacker — the same image model Standard
// demos use — which the editor then makes clickable with hotspots.

// captureVisibleTab is rate-limited (~2/sec); pace bands to stay under it and to
// let lazy content paint. Cap the band count so a very long page can't run away.
const BAND_DELAY_MS = 350
const MAX_BANDS = 20
// Sanity cap so a giant HiDPI page can't produce an un-uploadable image.
const MAX_IMAGE_BYTES = 40 * 1024 * 1024

export async function captureScreenshotStep(label, onProgress) {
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
    if (onProgress) onProgress(captured, bandCount)
  }

  docEl.scrollTop = startY

  if (!captured) throw new Error('Screenshot capture failed')

  // PNG keeps UI text and thin lines lossless — the point is a close-to-real,
  // crisp screenshot.
  const dataUrl = canvas.toDataURL('image/png')
  if (dataUrl.length * 0.75 > MAX_IMAGE_BYTES) {
    throw new Error('Screenshot too large — try a smaller capture size.')
  }

  return {
    id: crypto.randomUUID(),
    label,
    dataUrl,
    width: canvas.width,
    height: canvas.height,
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
