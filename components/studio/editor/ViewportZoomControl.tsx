'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

/** Editor-only canvas zoom: 'fit' (default layout, no transform) or a percent
 *  relative to the fit size. Does not affect the published demo. */
export type ViewportZoom = number | 'fit'

export const ZOOM_PRESETS = [50, 75, 100, 125, 150, 200]
const ZOOM_MIN = 25
const ZOOM_MAX = 300

/**
 * Viewport-zoom state + touchpad pinch support. Attach `wheelRef` to the
 * scrollable canvas container: pinch gestures (and Ctrl+scroll — browsers
 * report both as a wheel event with `ctrlKey`) zoom continuously, while plain
 * scrolling keeps panning. `scale` is null in 'fit' mode, else zoom / 100.
 *
 * `wheelRef` is a callback ref so the non-passive listener survives the
 * container unmounting/remounting (e.g. switching to the page editor and back).
 */
export function useViewportZoom() {
  const [zoom, setZoom] = useState<ViewportZoom>('fit')
  const zoomRef = useRef(zoom)
  useEffect(() => { zoomRef.current = zoom })

  const cleanupRef = useRef<(() => void) | null>(null)
  const wheelRef = useCallback((el: HTMLElement | null) => {
    cleanupRef.current?.()
    cleanupRef.current = null
    if (!el) return
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey) return // plain wheel = scroll/pan; only pinch zooms
      e.preventDefault() // stop the browser's page zoom
      const cur = zoomRef.current === 'fit' ? 100 : (zoomRef.current as number)
      let next = Math.round(cur * Math.exp(-e.deltaY * 0.01))
      next = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, next))
      if (Math.abs(next - 100) <= 2) next = 100 // snap to 100%
      setZoom(next)
    }
    // passive: false — preventDefault() is required to suppress browser zoom.
    el.addEventListener('wheel', onWheel, { passive: false })
    cleanupRef.current = () => el.removeEventListener('wheel', onWheel)
  }, [])
  useEffect(() => () => { cleanupRef.current?.() }, [])

  const zoomIn = useCallback(() => {
    setZoom((z) => {
      const cur = z === 'fit' ? 100 : z
      return ZOOM_PRESETS.find((p) => p > cur) ?? Math.max(cur, ZOOM_PRESETS[ZOOM_PRESETS.length - 1])
    })
  }, [])
  const zoomOut = useCallback(() => {
    setZoom((z) => {
      const cur = z === 'fit' ? 100 : z
      return [...ZOOM_PRESETS].reverse().find((p) => p < cur) ?? Math.min(cur, ZOOM_PRESETS[0])
    })
  }, [])

  return {
    zoom,
    setZoom,
    zoomIn,
    zoomOut,
    /** null in 'fit' mode; otherwise the CSS scale factor. */
    scale: zoom === 'fit' ? null : zoom / 100,
    wheelRef,
  }
}

/** The floating zoom pill: [Fit] [−] [100% ▾] [+]. Position it via a wrapper. */
export default function ViewportZoomControl({
  zoom,
  onZoom,
  onZoomIn,
  onZoomOut,
}: {
  zoom: ViewportZoom
  onZoom: (z: ViewportZoom) => void
  onZoomIn: () => void
  onZoomOut: () => void
}) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const fit = zoom === 'fit'

  return (
    <div className="relative flex items-center gap-1" style={{ background: 'var(--panel)', border: '1px solid var(--border)', borderRadius: 10, padding: 3, boxShadow: 'var(--sh-sm)' }}>
      <button
        onClick={() => onZoom('fit')}
        title={t('studio.zoomFit')}
        className="font-mono"
        style={{ fontSize: 11, fontWeight: 700, padding: '4px 9px', borderRadius: 7, color: fit ? 'var(--primary-ink)' : 'var(--text-muted)', background: fit ? 'var(--primary-soft)' : 'transparent' }}
      >
        {t('studio.vmFit')}
      </button>
      <button
        onClick={onZoomOut}
        title={t('studio.vmZoomOut')}
        aria-label={t('studio.vmZoomOut')}
        className="grid place-items-center"
        style={{ width: 22, height: 22, borderRadius: 7, color: 'var(--text-muted)', fontSize: 13, fontWeight: 700 }}
      >
        −
      </button>
      <button
        onClick={() => setOpen((o) => !o)}
        className="font-mono"
        style={{ fontSize: 11, fontWeight: 700, padding: '4px 7px', borderRadius: 7, minWidth: 46, color: fit ? 'var(--text-dim)' : 'var(--primary-ink)', background: fit ? 'transparent' : 'var(--primary-soft)' }}
      >
        {fit ? 100 : zoom}%<span style={{ marginLeft: 3, fontSize: 8 }}>▾</span>
      </button>
      <button
        onClick={onZoomIn}
        title={t('studio.vmZoomIn')}
        aria-label={t('studio.vmZoomIn')}
        className="grid place-items-center"
        style={{ width: 22, height: 22, borderRadius: 7, color: 'var(--text-muted)', fontSize: 13, fontWeight: 700 }}
      >
        +
      </button>

      {open && (
        <>
          <div className="fixed inset-0" style={{ zIndex: 50 }} onClick={() => setOpen(false)} />
          <div
            className="absolute right-0 top-full mt-1.5 p-1 rounded-lg flex flex-col"
            style={{ background: 'var(--panel)', border: '1px solid var(--panel-border)', boxShadow: 'var(--sh-lg)', zIndex: 60, minWidth: 88 }}
          >
            {ZOOM_PRESETS.map((p) => {
              const on = zoom === p
              return (
                <button
                  key={p}
                  onClick={() => { onZoom(p); setOpen(false) }}
                  className="font-mono text-left"
                  style={{ fontSize: 11.5, fontWeight: 700, padding: '5px 9px', borderRadius: 6, color: on ? 'var(--primary-ink)' : 'var(--text)', background: on ? 'var(--primary-soft)' : 'transparent' }}
                  onMouseEnter={(e) => { if (!on) e.currentTarget.style.background = 'var(--surface)' }}
                  onMouseLeave={(e) => { if (!on) e.currentTarget.style.background = 'transparent' }}
                >
                  {p}%
                </button>
              )
            })}
          </div>
        </>
      )}
    </div>
  )
}
