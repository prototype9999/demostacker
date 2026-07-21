'use client'

import { useLayoutEffect, useState, type RefObject } from 'react'

/**
 * Toolbar flip logic shared by InlineText and RichInlineText. The toolbar sits
 * above the slot, left-aligned, by default; near the top of the device frame it
 * would be clipped by the frame's overflow (and slide under the sticky editor
 * chrome), so flip it below there — and right-align it when the ~240px toolbar
 * would overrun the frame's right edge.
 */
export function useToolbarFlip(anchorRef: RefObject<HTMLElement | null>, selected: boolean) {
  const [flipBelow, setFlipBelow] = useState(false)
  const [flipRight, setFlipRight] = useState(false)
  useLayoutEffect(() => {
    if (!selected) return
    const anchor = anchorRef.current
    if (!anchor) return
    const rect = anchor.getBoundingClientRect()
    const frame = anchor.closest('.frame')
    const frameRect = frame?.getBoundingClientRect()
    const nearFrameTop = frameRect ? rect.top - frameRect.top < 56 : false
    setFlipBelow(nearFrameTop || rect.top < 120)
    setFlipRight(!!frameRect && frameRect.right - rect.left < 240)
  }, [selected, anchorRef])
  return { flipBelow, flipRight }
}
