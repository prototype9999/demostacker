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
export function useSandboxPreload(
  htmlUrls: string[],
  overrides?: Record<string, string>,
): Record<string, string> {
  const key = htmlUrls.join('|')
  // Re-run when overridden HTML changes (e.g. unsaved editor edits in Preview).
  const overrideKey = overrides ? htmlUrls.map((u) => (overrides[u] ? overrides[u].length : 0)).join(',') : ''
  const [blobs, setBlobs] = useState<Record<string, string>>({})

  useEffect(() => {
    let cancelled = false
    const created: string[] = []
    const urls = key ? key.split('|') : []
    Promise.all(
      urls.map(async (url) => {
        try {
          // Prefer in-memory HTML (editor preview) over fetching the stored file.
          const provided = overrides && overrides[url]
          const text = provided != null ? provided : await fetchText(url)
          if (text == null) return [url, url] as const
          const blobUrl = URL.createObjectURL(new Blob([text], { type: 'text/html' }))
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, overrideKey])

  return blobs
}

async function fetchText(url: string): Promise<string | null> {
  try {
    const r = await fetch(url)
    if (!r.ok) return null
    return await r.text()
  } catch {
    return null
  }
}
