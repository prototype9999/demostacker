'use client'

import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import SandboxFrame from './SandboxFrame'
import type { SandboxScreen, LinkMap } from '@/lib/studio/sandbox-types'

/**
 * Plays a sandbox demo: renders the active screen full-viewport and navigates
 * between screens when a click matches a linkmap entry. Used both for the in-editor
 * preview and the public player. `onEvent` (public only) logs interactions.
 */
export default function SandboxPlayer({
  screens,
  linkmap,
  onEvent,
}: {
  screens: SandboxScreen[]
  linkmap: LinkMap
  onEvent?: (screenId: string, selector: string) => void
}) {
  const { t } = useTranslation()
  const [activeIndex, setActiveIndex] = useState(0)
  const indexById = useMemo(() => {
    const m: Record<string, number> = {}
    screens.forEach((s, i) => (m[s.id] = i))
    return m
  }, [screens])

  const screen = screens[activeIndex]
  if (!screen) {
    return (
      <div className="flex items-center justify-center h-full w-full text-sm" style={{ color: 'var(--text-muted)' }}>
        {t('studio.sbxNoScreens')}
      </div>
    )
  }

  const handleClick = (selector: string) => {
    const target = linkmap[screen.id]?.[selector]
    if (target && target in indexById) setActiveIndex(indexById[target])
  }

  return (
    <div className="relative h-full w-full" style={{ background: 'var(--bg)' }}>
      <SandboxFrame
        key={screen.id}
        htmlUrl={screen.html_url}
        edits={screen.edits}
        onClick={(c) => handleClick(c.selector)}
        onEvent={(selector) => onEvent?.(screen.id, selector)}
        className="h-full w-full"
        style={{ border: 'none', display: 'block' }}
      />
      {screens.length > 1 && (
        <div
          className="absolute left-1/2 bottom-4 -translate-x-1/2 flex items-center gap-1.5 px-2.5 py-1.5 rounded-full"
          style={{ background: 'var(--panel)', border: '1px solid var(--border)', boxShadow: 'var(--sh-md)' }}
        >
          {screens.map((s, i) => (
            <button
              key={s.id}
              onClick={() => setActiveIndex(i)}
              title={s.label}
              className="rounded-full transition-all"
              style={{
                width: i === activeIndex ? 18 : 8,
                height: 8,
                background: i === activeIndex ? '#FA7A05' : 'var(--border)',
              }}
            />
          ))}
        </div>
      )}
    </div>
  )
}
