'use client'

import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { DemoStep } from '@/lib/studio/types'
import ElementInspector from './ElementInspector'

// A single-open vertical accordion of every step. The open row is always the
// active step (== the step on the canvas == the highlighted thumbnail), so
// editing here, on the left rail, or on the canvas all stay in sync.
export default function StepAccordion({
  steps,
  activeIndex,
  selectedElementId,
  onSelectStep,
  onChangeStep,
  onSelectElement,
}: {
  steps: DemoStep[]
  activeIndex: number
  selectedElementId: string | null
  onSelectStep: (index: number) => void
  onChangeStep: (step: DemoStep) => void
  onSelectElement: (id: string | null) => void
}) {
  const { t } = useTranslation()
  const [openIndex, setOpenIndex] = useState<number | null>(activeIndex)

  // Follow the active step when it's changed elsewhere (left rail / canvas)...
  useEffect(() => {
    setOpenIndex(activeIndex)
  }, [activeIndex])
  // ...and make sure the row is open when a beacon gets selected on the canvas.
  useEffect(() => {
    if (selectedElementId) setOpenIndex(activeIndex)
  }, [selectedElementId, activeIndex])

  const inputCls = 'w-full px-2 py-1.5 rounded-md text-sm'
  const inputStyle = { background: 'var(--bg)', color: 'var(--text)', border: '1px solid var(--border)' }

  return (
    <div className="flex flex-col gap-2">
      <span className="text-xs font-bold uppercase tracking-wide" style={{ color: 'var(--text-muted)' }}>
        {t('studio.steps')}
      </span>

      {steps.length === 0 ? (
        <p className="text-xs" style={{ color: 'var(--text-muted)' }}>{t('studio.noSteps')}</p>
      ) : (
        <div className="flex flex-col gap-2">
          {steps.map((step, i) => {
            const open = openIndex === i
            const isActive = activeIndex === i
            const headerClick = () => {
              if (open) {
                setOpenIndex(null)
              } else {
                setOpenIndex(i)
                onSelectStep(i)
              }
            }
            return (
              <div
                key={step.id}
                className="rounded-lg overflow-hidden"
                style={{ border: `1px solid ${isActive ? '#FA7A05' : 'var(--border)'}`, background: 'var(--bg)' }}
              >
                <button
                  onClick={headerClick}
                  className="w-full flex items-center gap-2 px-2 py-2 text-left"
                  style={{ background: open ? 'var(--surface)' : 'transparent' }}
                >
                  <span
                    className="shrink-0 w-5 h-5 rounded-md flex items-center justify-center text-[11px] font-bold"
                    style={{ background: isActive ? '#FA7A05' : 'var(--border)', color: isActive ? '#fff' : 'var(--text-muted)' }}
                  >
                    {i + 1}
                  </span>
                  <span className="flex-1 min-w-0 truncate text-sm font-medium" style={{ color: 'var(--text)' }}>
                    {step.title?.trim() || t('studio.stepN', { n: i + 1 })}
                  </span>
                  <span
                    className="shrink-0 flex items-center justify-center w-6 h-6 rounded-md transition-transform"
                    style={{
                      color: isActive ? '#FA7A05' : 'var(--text)',
                      background: open ? 'var(--bg)' : 'transparent',
                      transform: open ? 'rotate(180deg)' : 'none',
                    }}
                  >
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                      <path d="m6 9 6 6 6-6" />
                    </svg>
                  </span>
                </button>

                {open && (
                  <div className="flex flex-col gap-3 p-2 pt-2" style={{ borderTop: '1px solid var(--border)' }}>
                    <input
                      value={step.title ?? ''}
                      onChange={(e) => onChangeStep({ ...step, title: e.target.value })}
                      placeholder={t('studio.stepTitle')}
                      className={inputCls}
                      style={inputStyle}
                    />
                    <textarea
                      value={step.caption ?? ''}
                      onChange={(e) => onChangeStep({ ...step, caption: e.target.value })}
                      placeholder={t('studio.stepCaption')}
                      rows={2}
                      className={`${inputCls} resize-none`}
                      style={inputStyle}
                    />

                    {/* Per-element callout controls, nested under the active step. */}
                    {isActive && selectedElementId ? (
                      <ElementInspector
                        step={step}
                        elementId={selectedElementId}
                        onChange={onChangeStep}
                        onSelect={onSelectElement}
                      />
                    ) : (
                      <p className="text-xs" style={{ color: 'var(--text-muted)' }}>{t('studio.drawHint')}</p>
                    )}
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
