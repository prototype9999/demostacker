'use client'

import { useEffect, useState } from 'react'

/**
 * Prefetches every screen's HTML once and returns a map of `html_url → text/html
 * Blob URL`, so screen switches are instant (no per-swap network fetch). Blob URLs
 * are revoked when the set of URLs changes or on unmount.
 *
 * The Blob URL (explicit `text/html`) is also what makes the clone render as a page
 * rather than source — see SandboxFrame for the rationale.
 */
export function useSandboxPreload(htmlUrls: string[]): Record<string, string> {
  const key = htmlUrls.join('|')
  const [blobs, setBlobs] = useState<Record<string, string>>({})

  useEffect(() => {
    let cancelled = false
    const created: string[] = []
    const urls = key ? key.split('|') : []
    Promise.all(
      urls.map(async (url) => {
        try {
          const r = await fetch(url)
          if (!r.ok) return [url, url] as const // fallback to the raw URL
          const blobUrl = URL.createObjectURL(new Blob([await r.text()], { type: 'text/html' }))
          created.push(blobUrl)
          return [url, blobUrl] as const
        } catch {
          return [url, url] as const
        }
      }),
    ).then((pairs) => {
      if (cancelled) {
        created.forEach((u) => URL.revokeObjectURL(u))
        return
      }
      setBlobs(Object.fromEntries(pairs))
    })
    return () => {
      cancelled = true
      created.forEach((u) => URL.revokeObjectURL(u))
    }
  }, [key])

  return blobs
}
