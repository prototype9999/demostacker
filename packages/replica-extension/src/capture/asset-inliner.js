// Inlines <img>, <svg image> and <canvas> content as data URIs so the captured
// screen fires zero external requests. Oversized images become a 1px placeholder;
// tainted canvases are left untouched.

import { urlToDataUri } from './net.js'

// Per-image inline cap. The capture aims to reproduce the live app faithfully, and
// the full HTML now lands in Supabase Storage (not a size-limited message/row), so
// this is generous — only a runaway asset (e.g. a multi-MB hero/video poster) falls
// back to the placeholder. Fonts and CSS url() assets are inlined uncapped elsewhere.
const MAX_KB = 5000
const PLACEHOLDER = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7'

export async function inlineAllAssets(clone) {
  await Promise.all([inlineImages(clone), inlineSvgImages(clone)])
  await inlineCanvas(clone) // reads the live DOM — keep sequential
}

async function inlineImages(clone) {
  for (const img of Array.from(clone.querySelectorAll('img[src]'))) {
    if (img.src.startsWith('data:')) continue
    try {
      img.src = await urlToDataUri(img.src, MAX_KB)
    } catch {
      img.src = PLACEHOLDER
      img.setAttribute('data-replica-failed', 'true')
    }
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

async function inlineSvgImages(clone) {
  for (const img of Array.from(clone.querySelectorAll('svg image'))) {
    const href = img.getAttribute('href') || img.getAttribute('xlink:href')
    if (!href || href.startsWith('data:')) continue
    try {
      img.setAttribute('href', await urlToDataUri(new URL(href, location.href).href))
      img.removeAttribute('xlink:href')
    } catch {
      console.warn(`[replica] SVG image failed: ${href}`)
    }
  }
}
