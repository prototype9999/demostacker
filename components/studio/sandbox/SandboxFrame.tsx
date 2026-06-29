'use client'

import { useEffect, useRef, type CSSProperties } from 'react'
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
  edits,
  onClick,
  onEvent,
  className,
  style,
}: {
  htmlUrl: string
  edits?: Edits
  onClick?: (click: SandboxClick) => void
  onEvent?: (selector: string) => void
  className?: string
  style?: CSSProperties
}) {
  const ref = useRef<HTMLIFrameElement>(null)
  const readyRef = useRef(false)
  // Keep the latest callbacks/edits without re-subscribing the message listener.
  const onClickRef = useRef(onClick)
  const onEventRef = useRef(onEvent)
  const editsRef = useRef(edits)
  onClickRef.current = onClick
  onEventRef.current = onEvent
  editsRef.current = edits

  const applyEdits = () => {
    const win = ref.current?.contentWindow
    if (win) win.postMessage({ type: 'sandbox:applyEdits', edits: editsRef.current || {} }, '*')
  }

  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      if (!ref.current || e.source !== ref.current.contentWindow) return
      const data = e.data
      if (!data || typeof data !== 'object') return
      if (data.type === 'sandbox:ready') {
        readyRef.current = true
        applyEdits()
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

  // Re-apply when edits change or the screen is swapped.
  useEffect(() => {
    if (readyRef.current) applyEdits()
  }, [edits, htmlUrl])

  return (
    <iframe
      ref={ref}
      src={htmlUrl}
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
