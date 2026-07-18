'use client'

import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { DemoStep, SectionMeta } from '@/lib/studio/types'
import { groupSteps } from '@/lib/studio/sections'

/**
 * On-canvas preview of the guided-tour "Chapters" button and panel, mirroring
 * the player (DemoPlayer) so the author sees exactly how it looks. Clicking a
 * chapter jumps the editor to that chapter's first step. Chapter labels come
 * from the section names (edited in the steps rail) — there is no card text to
 * edit here.
 */
export default function TourPreview({
  steps,
  sections,
  title,
  activeIndex,
  onJump,
  accent = '#FA7A05',
}: {
  steps: DemoStep[]
  sections: SectionMeta[]
  title?: string
  activeIndex: number
  onJump: (index: number) => void
  /** Demo-level accent for the chapter badges (defaults to brand orange). */
  accent?: string
}) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)

  const chapters = groupSteps(steps, sections).filter((g) => g.items.length > 0)
  if (chapters.length === 0) return null
  const activeChapter = chapters.findIndex((g) => g.items.some((it) => it.index === activeIndex))

  return (
    <>
      {!open && (
        <button
          onClick={() => setOpen(true)}
          className="absolute bottom-3 left-3 z-20 flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-semibold text-white pointer-events-auto"
          style={{ background: '#14213D', boxShadow: '0 6px 18px rgba(0,0,0,0.3)' }}
        >
          <span>☰ {t('studio.chapters')}</span>
          {activeChapter >= 0 && (
            <span className="w-5 h-5 rounded-full flex items-center justify-center text-[10px]" style={{ background: accent }}>
              {activeChapter + 1}
            </span>
          )}
        </button>
      )}

      {open && (
        <div
          className="absolute inset-0 z-40 flex items-center justify-center pointer-events-auto p-4"
          style={{ background: 'rgba(6,10,18,0.6)', backdropFilter: 'blur(2px)' }}
          onClick={() => setOpen(false)}
        >
          <div
            className="rounded-2xl w-[min(100%,26rem)] max-h-[85%] overflow-auto p-5"
            style={{ background: '#14213D', color: '#fff', boxShadow: '0 20px 60px rgba(0,0,0,0.45)' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between">
              <div className="text-lg font-bold">{title || t('studio.chapters')}</div>
              <button onClick={() => setOpen(false)} className="text-white/60 text-sm leading-none">✕</button>
            </div>
            <div className="text-xs mb-3" style={{ color: 'rgba(255,255,255,0.7)' }}>{t('studio.tourSubtitle')}</div>
            <div className="flex flex-col">
              {chapters.map((g, i) => (
                <button
                  key={g.section?.id ?? 'ungrouped'}
                  onClick={() => { onJump(g.items[0].index); setOpen(false) }}
                  className="flex items-center gap-3 py-2.5 text-left"
                  style={{ borderTop: i > 0 ? '1px solid rgba(255,255,255,0.08)' : 'none' }}
                >
                  <span
                    className="w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold shrink-0"
                    style={{ background: i === activeChapter ? accent : 'rgba(255,255,255,0.12)' }}
                  >
                    {i + 1}
                  </span>
                  <span className="flex-1 text-sm font-medium">{g.section?.name ?? t('studio.ungrouped')}</span>
                  <span className="text-xs" style={{ color: 'rgba(255,255,255,0.6)' }}>
                    {t('studio.stepCount', { count: g.items.length })}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </>
  )
}
