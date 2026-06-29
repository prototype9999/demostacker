'use client'

import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import SandboxFrame from './SandboxFrame'
import { useSandboxPreload } from './useSandboxPreload'
import { asInteraction } from '@/lib/studio/sandbox-types'
import type { SandboxScreen, InteractionMap } from '@/lib/studio/sandbox-types'

/**
 * Plays a sandbox demo as a free-roam exploration: the active screen fills the
 * viewport, clicking a wired element opens the target screen (as an overlay or a
 * full swap), and clicking a non-wired area briefly pulses what IS clickable. All
 * screens are preloaded and kept mounted so navigation is instant. Used for both the
 * in-editor preview and the public player; `onEvent` (public) logs interactions.
 */
export default function SandboxPlayer({
  screens,
  interactions,
  onEvent,
  htmlByUrl,
}: {
  screens: SandboxScreen[]
  interactions: InteractionMap
  onEvent?: (screenId: string, selector: string) => void
  /** In-memory HTML per html_url — used by the editor Preview to show unsaved edits. */
  htmlByUrl?: Record<string, string>
}) {
  const { t } = useTranslation()
  const [activeIndex, setActiveIndex] = useState(0)
  const [overlayId, setOverlayId] = useState<string | null>(null)
  const [hint, setHint] = useState<{ token: number; selectors: string[]; screenId: string } | null>(null)
  const [menuOpen, setMenuOpen] = useState(false)

  const blobs = useSandboxPreload(useMemo(() => screens.map((s) => s.html_url), [screens]), htmlByUrl)
  const indexById = useMemo(() => {
    const m: Record<string, number> = {}
    screens.forEach((s, i) => (m[s.id] = i))
    return m
  }, [screens])

  // Close the overlay on Escape.
  useEffect(() => {
    if (!overlayId) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOverlayId(null)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [overlayId])

  if (screens.length === 0) {
    return (
      <div className="flex items-center justify-center h-full w-full text-sm" style={{ color: 'var(--text-muted)' }}>
        {t('studio.sbxNoScreens')}
      </div>
    )
  }

  const handleClick = (screenId: string, selector: string) => {
    onEvent?.(screenId, selector)
    const raw = interactions[screenId]?.[selector]
    if (raw) {
      const it = asInteraction(raw)
      if (!(it.target in indexById)) return
      if (it.type === 'overlay') setOverlayId(it.target)
      else {
        setOverlayId(null)
        setActiveIndex(indexById[it.target])
      }
      return
    }
    // Mis-click on a non-wired area → show what's clickable on this screen.
    const sels = Object.keys(interactions[screenId] || {})
    if (sels.length) setHint({ token: Date.now(), selectors: sels, screenId })
  }

  const overlayScreen = overlayId ? screens[indexById[overlayId]] : null

  return (
    <div className="relative h-full w-full overflow-hidden" style={{ background: 'var(--bg)' }}>
      {/* All screens mounted; only the active one is visible, so switching is instant. */}
      {screens.map((s, i) => (
        <div
          key={s.id}
          className="absolute inset-0"
          style={{ visibility: i === activeIndex ? 'visible' : 'hidden', zIndex: i === activeIndex ? 1 : 0 }}
        >
          <SandboxFrame
            htmlUrl={s.html_url}
            src={blobs[s.html_url]}
            edits={s.edits}
            onClick={(c) => handleClick(s.id, c.selector)}
            onEvent={(selector) => onEvent?.(s.id, selector)}
            hint={hint && hint.screenId === s.id ? { token: hint.token, selectors: hint.selectors } : undefined}
            className="h-full w-full"
            style={{ border: 'none', display: 'block' }}
          />
        </div>
      ))}

      {/* Overlay (dropdown feel): the wired target rendered over the current screen. */}
      {overlayScreen && (
        <div
          className="absolute inset-0 z-20 flex items-center justify-center"
          style={{ background: 'rgba(10,12,20,0.35)' }}
          onClick={() => setOverlayId(null)}
        >
          <div
            className="relative overflow-hidden"
            style={{ width: '92%', height: '88%', borderRadius: 12, boxShadow: 'var(--sh-lg)', background: 'var(--bg)' }}
            onClick={(e) => e.stopPropagation()}
          >
            <button
              onClick={() => setOverlayId(null)}
              className="absolute top-2 right-2 z-10 grid place-items-center rounded-full"
              style={{ width: 28, height: 28, background: 'var(--panel)', border: '1px solid var(--border)', color: 'var(--text)' }}
              aria-label={t('studio.sbxClose')}
            >
              ✕
            </button>
            <SandboxFrame
              htmlUrl={overlayScreen.html_url}
              src={blobs[overlayScreen.html_url]}
              edits={overlayScreen.edits}
              onClick={(c) => handleClick(overlayScreen.id, c.selector)}
              onEvent={(selector) => onEvent?.(overlayScreen.id, selector)}
              className="h-full w-full"
              style={{ border: 'none', display: 'block' }}
            />
          </div>
        </div>
      )}

      {/* Free-roam controls: Home + a jump-to-screen menu (no sequential next/prev). */}
      {screens.length > 1 && (
        <div className="absolute left-1/2 bottom-4 -translate-x-1/2 z-30 flex items-center gap-2">
          <button
            onClick={() => { setOverlayId(null); setActiveIndex(0); setMenuOpen(false) }}
            className="px-3 py-1.5 rounded-full text-xs font-semibold"
            style={{ background: 'var(--panel)', border: '1px solid var(--border)', color: 'var(--text)', boxShadow: 'var(--sh-sm)' }}
          >
            {t('studio.sbxHome')}
          </button>
          <div className="relative">
            <button
              onClick={() => setMenuOpen((o) => !o)}
              className="px-3 py-1.5 rounded-full text-xs font-semibold"
              style={{ background: 'var(--panel)', border: '1px solid var(--border)', color: 'var(--text)', boxShadow: 'var(--sh-sm)' }}
            >
              {screens[activeIndex]?.label || t('studio.sbxScreens')} ▾
            </button>
            {menuOpen && (
              <div
                className="absolute bottom-full mb-2 left-1/2 -translate-x-1/2 py-1 rounded-lg max-h-64 overflow-y-auto"
                style={{ background: 'var(--panel)', border: '1px solid var(--border)', boxShadow: 'var(--sh-md)', minWidth: 200 }}
              >
                {screens.map((s, i) => (
                  <button
                    key={s.id}
                    onClick={() => { setOverlayId(null); setActiveIndex(i); setMenuOpen(false) }}
                    className="block w-full text-left px-3 py-1.5 text-sm"
                    style={{ color: 'var(--text)', background: i === activeIndex ? 'var(--primary-soft)' : 'transparent' }}
                  >
                    {s.label}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
