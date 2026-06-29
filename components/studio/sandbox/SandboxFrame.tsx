'use client'

import { useEffect, useRef, useState, type CSSProperties } from 'react'
import type { Edits } from '@/lib/studio/sandbox-types'

/** A clicked element reported by the sandbox runtime. */
export interface SandboxClick {
  selector: string
  text: string
  editable: boolean
  /** Bounding rect of the clicked element in the iframe's viewport, for overlays. */
  rect: { x: number; y: number; w: number; h: number }
}

/**
 * Renders a captured Sandbox screen (self-contained HTML at `htmlUrl`) in an
 * isolated iframe and bridges the injected runtime's postMessage protocol.
 *
 * The HTML is fetched and loaded via a Blob URL (explicit `text/html`) rather than
 * pointing the iframe straight at `htmlUrl`: Supabase neutralizes how public-bucket
 * HTML is served, so a direct `src` makes the browser show the source as text
 * instead of rendering the page. A client-built Blob URL renders reliably regardless
 * of Storage's response headers.
 *
 * `sandbox="allow-scripts"` (no `allow-same-origin`) gives the clone an opaque
 * origin: its runtime can run and talk to us, but it can't reach the app's session,
 * cookies, or storage. The HTML is fully self-contained, so it needs nothing else.
 *
 * Edits are pushed to the runtime on load and whenever they change. Clicks and
 * analytics events are surfaced via callbacks. Messages are filtered to this
 * iframe's window so multiple frames don't cross-talk.
 */
export default function SandboxFrame({
  htmlUrl,
  src,
  edits,
  annotate,
  hint,
  onClick,
  onEvent,
  className,
  style,
}: {
  htmlUrl: string
  /** Preloaded Blob URL (from useSandboxPreload). When set, skips the per-mount fetch. */
  src?: string
  edits?: Edits
  /** Editor cue: selectors to persistently outline (wired interactions + edited text). */
  annotate?: { interactions: string[]; edits: string[] }
  /** Player hint: bump `token` to briefly pulse `selectors` (e.g. on a mis-click). */
  hint?: { token: number; selectors: string[] }
  onClick?: (click: SandboxClick) => void
  onEvent?: (selector: string) => void
  className?: string
  style?: CSSProperties
}) {
  const ref = useRef<HTMLIFrameElement>(null)
  const readyRef = useRef(false)
  // The iframe src: a Blob URL built from the fetched HTML (or the raw htmlUrl as a
  // best-effort fallback if the fetch fails).
  const [frameSrc, setFrameSrc] = useState<string | undefined>(src)
  // Keep the latest callbacks/edits/cues without re-subscribing the message listener.
  const onClickRef = useRef(onClick)
  const onEventRef = useRef(onEvent)
  const editsRef = useRef(edits)
  const annotateRef = useRef(annotate)
  onClickRef.current = onClick
  onEventRef.current = onEvent
  editsRef.current = edits
  annotateRef.current = annotate

  const postToFrame = (msg: unknown) => {
    const win = ref.current?.contentWindow
    if (win) win.postMessage(msg, '*')
  }
  const applyEdits = () => postToFrame({ type: 'sandbox:applyEdits', edits: editsRef.current || {} })
  const applyAnnotate = () => {
    if (annotateRef.current) postToFrame({ type: 'sandbox:annotate', ...annotateRef.current })
  }

  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      if (!ref.current || e.source !== ref.current.contentWindow) return
      const data = e.data
      if (!data || typeof data !== 'object') return
      if (data.type === 'sandbox:ready') {
        readyRef.current = true
        applyEdits()
        applyAnnotate()
      } else if (data.type === 'sandbox:click') {
        const r = data.rect || {}
        onClickRef.current?.({
          selector: String(data.selector || ''),
          text: String(data.text || ''),
          editable: !!data.editable,
          rect: { x: +r.x || 0, y: +r.y || 0, w: +r.w || 0, h: +r.h || 0 },
        })
      } else if (data.type === 'sandbox:event') {
        onEventRef.current?.(String(data.selector || ''))
      }
    }
    window.addEventListener('message', onMessage)
    return () => window.removeEventListener('message', onMessage)
  }, [])

  // Load the HTML via a Blob URL so it renders as a page regardless of how Storage
  // serves the object. If a preloaded `src` is supplied (useSandboxPreload), use it
  // directly — instant, and the hook owns its revocation. Otherwise self-fetch.
  useEffect(() => {
    if (src) {
      readyRef.current = false
      setFrameSrc(src)
      return
    }
    let cancelled = false
    let objectUrl: string | null = null
    readyRef.current = false
    setFrameSrc(undefined)
    fetch(htmlUrl)
      .then((r) => {
        if (!r.ok) throw new Error(`Failed to load screen (${r.status})`)
        return r.text()
      })
      .then((html) => {
        if (cancelled) return
        objectUrl = URL.createObjectURL(new Blob([html], { type: 'text/html' }))
        setFrameSrc(objectUrl)
      })
      .catch(() => {
        if (!cancelled) setFrameSrc(htmlUrl)
      })
    return () => {
      cancelled = true
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [htmlUrl, src])

  // Re-apply edits / annotations when they change or the screen is swapped.
  useEffect(() => {
    if (readyRef.current) applyEdits()
  }, [edits, htmlUrl, src])
  useEffect(() => {
    if (readyRef.current) applyAnnotate()
  }, [annotate, htmlUrl, src])

  // Pulse a hint when the token changes.
  useEffect(() => {
    if (readyRef.current && hint && hint.token > 0) {
      postToFrame({ type: 'sandbox:hint', selectors: hint.selectors })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hint?.token])

  return (
    <iframe
      ref={ref}
      src={frameSrc}
      onLoad={() => {
        // A swapped src resets the runtime; wait for its 'ready' before applying.
        readyRef.current = false
      }}
      sandbox="allow-scripts"
      className={className}
      style={style}
      title="Sandbox screen"
    />
  )
}
