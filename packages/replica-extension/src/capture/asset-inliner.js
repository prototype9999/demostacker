// Inlines <img>, <svg image> and <canvas> content as data URIs so the captured
// screen fires zero external requests. Oversized images become a 1px placeholder;
// tainted canvases are left untouched.

import { inlineAsset, pooled } from './net.js'

// Per-image inline cap. The capture aims to reproduce the live app faithfully, and
// the full HTML now lands in Supabase Storage (not a size-limited message/row), so
// this is generous — only a runaway asset (e.g. a multi-MB hero/video poster) falls
// back to the placeholder. Fonts and CSS url() assets are inlined uncapped elsewhere.
const MAX_KB = 5000
const CONCURRENCY = 6
const PLACEHOLDER = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7'

export async function inlineAllAssets(clone, budget) {
  await Promise.all([inlineImages(clone, budget), inlineSvgImages(clone, budget)])
  await inlineCanvas(clone) // reads the live DOM — keep sequential
}

async function inlineImages(clone, budget) {
  // Pair each cloned <img> with its live counterpart (same DOM order) so we can
  // read pixels straight from the already-decoded image instead of refetching.
  const liveImgs = Array.from(document.querySelectorAll('img'))
  const clonedImgs = Array.from(clone.querySelectorAll('img'))
  const jobs = []
  clonedImgs.forEach((img, i) => {
    if (!img.getAttribute('src') || img.src.startsWith('data:')) return
    jobs.push({ img, live: liveImgs[i] })
  })

  await pooled(jobs, CONCURRENCY, async ({ img, live }) => {
    // 1. No network: draw the already-loaded image to a canvas. This is the big
    //    win on heavy SPAs — same-origin images that 404 on a fresh fetch (served
    //    dynamically / behind a service worker) are already decoded in the DOM.
    const drawn = drawImageToDataUri(live)
    if (drawn) {
      img.src = drawn
      return
    }
    // 2. Fall back to fetching (handles cross-origin/tainted images the canvas
    //    can't read), deduped and budget-bounded.
    const dataUri = await inlineAsset(img.src, budget, MAX_KB)
    if (dataUri) {
      img.src = dataUri
    } else {
      img.src = PLACEHOLDER
      img.setAttribute('data-replica-failed', 'true')
    }
  })
}

/** Render a fully-loaded, same-origin (untainted) image to a PNG data URI without
 *  any network request. Returns null if the image isn't ready or the canvas is
 *  tainted by cross-origin pixels (toDataURL then throws a SecurityError). */
function drawImageToDataUri(live) {
  if (!live || !live.complete || !live.naturalWidth) return null
  try {
    const canvas = document.createElement('canvas')
    canvas.width = live.naturalWidth
    canvas.height = live.naturalHeight
    canvas.getContext('2d').drawImage(live, 0, 0)
    return canvas.toDataURL('image/png')
  } catch {
    return null
  }
}

async function inlineCanvas(clone) {
  const live = Array.from(document.querySelectorAll('canvas'))
  const cloned = Array.from(clone.querySelectorAll('canvas'))
  live.forEach((c, i) => {
    if (!cloned[i]) return
    try {
      const img = document.createElement('img')
      img.src = c.toDataURL('image/png')
      img.width = c.width
      img.height = c.height
      cloned[i].replaceWith(img)
    } catch {
      console.warn('[replica] Canvas tainted — skipping')
    }
  })
}

async function inlineSvgImages(clone, budget) {
  const imgs = Array.from(clone.querySelectorAll('svg image')).filter((img) => {
    const href = img.getAttribute('href') || img.getAttribute('xlink:href')
    return href && !href.startsWith('data:')
  })
  await pooled(imgs, CONCURRENCY, async (img) => {
    const href = img.getAttribute('href') || img.getAttribute('xlink:href')
    let url
    try {
      url = new URL(href, location.href).href
    } catch {
      return
    }
    const dataUri = await inlineAsset(url, budget)
    if (dataUri) {
      img.setAttribute('href', dataUri)
      img.removeAttribute('xlink:href')
    }
  })
}
