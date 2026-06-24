'use client'

import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { Demo, DemoStep, StepElement, ElementCard } from '@/lib/studio/types'

const COLORS = ['#FA7A05', '#14213D', '#0d9488', '#e11d48', '#7c3aed']
const STYLES: NonNullable<StepElement['beaconStyle']>[] = ['pulse', 'ring', 'marker']
const clamp = (v: number, lo: number, hi: number) => Math.min(Math.max(v, lo), hi)

// Right-panel inspector for annotation (step) mode. Collapsible Demo / Step /
// Element / Card / Interaction sections over the active step + selected element.
export default function PropertiesPanel({
  demo,
  step,
  selectedElementId,
  onChangeStep,
  onSelectElement,
  onPatchMeta,
}: {
  demo: Demo
  step: DemoStep | undefined
  selectedElementId: string | null
  onChangeStep: (step: DemoStep) => void
  onSelectElement: (id: string | null) => void
  onPatchMeta: (patch: Partial<Pick<Demo, 'title' | 'description' | 'tour'>>) => void
}) {
  const { t } = useTranslation()
  const element = step?.hotspots.find((h) => h.id === selectedElementId)

  const updateElement = (patch: Partial<StepElement>) => {
    if (!step || !element) return
    onChangeStep({ ...step, hotspots: step.hotspots.map((h) => (h.id === element.id ? { ...h, ...patch } as StepElement : h)) })
  }
  const updateCard = (patch: Partial<ElementCard>) => {
    if (!element) return
    updateElement({ card: { ...(element.card ?? {}), ...patch } })
  }

  return (
    <div className="flex flex-col">
      {/* Demo */}
      <Section title={t('studio.propDemo')} icon="◆">
        <Field label={t('studio.demoTitle')}>
          <input className={inputCls} style={inputStyle} value={demo.title} onChange={(e) => onPatchMeta({ title: e.target.value })} />
        </Field>
        <Field label={t('studio.description')}>
          <textarea className={inputCls + ' resize-none'} style={inputStyle} rows={2} value={demo.description ?? ''} onChange={(e) => onPatchMeta({ description: e.target.value })} />
        </Field>
        <Toggle label={t('studio.tour')} checked={!!demo.tour?.enabled} onChange={(v) => onPatchMeta({ tour: { enabled: v } })} />
      </Section>

      {/* Step */}
      <Section title={t('studio.propStep')} icon="▸" defaultOpen>
        {step ? (
          <>
            <Field label={t('studio.stepTitle')}>
              <input className={inputCls} style={inputStyle} value={step.title ?? ''} onChange={(e) => onChangeStep({ ...step, title: e.target.value })} placeholder={t('studio.stepTitle')} />
            </Field>
            <Field label={t('studio.stepCaption')}>
              <textarea className={inputCls + ' resize-none'} style={inputStyle} rows={2} value={step.caption ?? ''} onChange={(e) => onChangeStep({ ...step, caption: e.target.value })} placeholder={t('studio.stepCaption')} />
            </Field>
          </>
        ) : (
          <p className="text-xs" style={{ color: 'var(--text-muted)' }}>{t('studio.noSteps')}</p>
        )}
      </Section>

      {/* Element */}
      <Section title={t('studio.propElement')} icon="◎" defaultOpen>
        {!step ? null : !element ? (
          <p className="text-xs" style={{ color: 'var(--text-muted)' }}>{t('studio.drawHint')}</p>
        ) : (
          <>
            <Field label={t('studio.elementType')}>
              <Segmented
                value="beacon"
                options={[{ value: 'beacon', label: t('studio.elemHotspot') }, { value: 'tooltip', label: t('studio.elemTooltip'), disabled: true }, { value: 'text', label: t('studio.elemTextModal'), disabled: true }]}
                onChange={() => {}}
              />
            </Field>
            <Field label={t('studio.beaconStyle')}>
              <Segmented
                value={element.beaconStyle ?? 'pulse'}
                options={STYLES.map((s) => ({ value: s, label: t(`studio.sty${s[0].toUpperCase()}${s.slice(1)}`) }))}
                onChange={(v) => updateElement({ beaconStyle: v as StepElement['beaconStyle'] })}
              />
            </Field>
            <Field label={t('studio.beaconColor')}>
              <div className="flex gap-2">
                {COLORS.map((c) => {
                  const on = (element.color ?? '#FA7A05').toLowerCase() === c.toLowerCase()
                  return (
                    <button
                      key={c}
                      onClick={() => updateElement({ color: c })}
                      className="w-6 h-6 rounded-full"
                      style={{ background: c, border: on ? '2px solid var(--text)' : '2px solid transparent', boxShadow: on ? '0 0 0 2px var(--bg) inset' : 'none' }}
                      aria-label={c}
                    />
                  )
                })}
              </div>
            </Field>
            <Field label={t('studio.beaconSize')}>
              <Slider
                value={Math.round(element.w * 100)}
                min={3}
                max={40}
                onChange={(v) => {
                  const newW = v / 100
                  const ratio = element.h / element.w
                  const cx = element.x + element.w / 2
                  const cy = element.y + element.h / 2
                  const newH = clamp(newW * ratio, 0.02, 1)
                  updateElement({
                    w: newW,
                    h: newH,
                    x: clamp(cx - newW / 2, 0, 1 - newW),
                    y: clamp(cy - newH / 2, 0, 1 - newH),
                  })
                }}
              />
            </Field>
            <Field label={t('studio.hotspotLabel')}>
              <input className={inputCls} style={inputStyle} value={element.label ?? ''} onChange={(e) => updateElement({ label: e.target.value })} placeholder={t('studio.hotspotLabel')} />
            </Field>
          </>
        )}
      </Section>

      {/* Card */}
      <Section title={t('studio.propCard')} icon="▭" defaultOpen>
        {!element ? (
          <p className="text-xs" style={{ color: 'var(--text-muted)' }}>{t('studio.selectStepToEdit')}</p>
        ) : !element.card ? (
          <button
            onClick={() => updateCard({ showNext: true })}
            className="px-3 py-2 rounded-md text-sm font-medium text-left"
            style={{ background: 'var(--bg)', color: 'var(--primary-ink)', border: '1px dashed var(--border)' }}
          >
            + {t('studio.card')}
          </button>
        ) : (
          <>
            <Field label={t('studio.cardTitle')}>
              <input className={inputCls} style={inputStyle} value={element.card.title ?? ''} onChange={(e) => updateCard({ title: e.target.value })} placeholder={t('studio.cardTitle')} />
            </Field>
            <Field label={t('studio.cardContent')}>
              <textarea className={inputCls + ' resize-none'} style={inputStyle} rows={3} value={element.card.body ?? ''} onChange={(e) => updateCard({ body: e.target.value })} placeholder={t('studio.cardBody')} />
            </Field>
            <Toggle label={t('studio.showNextButton')} checked={element.card.showNext ?? false} onChange={(v) => updateCard({ showNext: v })} />
            <button onClick={() => updateElement({ card: undefined })} className="text-xs text-left" style={{ color: 'var(--text-muted)' }}>✕ {t('studio.removeElement')}</button>
          </>
        )}
      </Section>

      {/* Interaction */}
      <Section title={t('studio.propInteraction')} icon="⟳">
        {!element ? (
          <p className="text-xs" style={{ color: 'var(--text-muted)' }}>{t('studio.selectStepToEdit')}</p>
        ) : (
          <Toggle label={t('studio.clickToAdvance')} checked={element.clickAdvance ?? false} onChange={(v) => updateElement({ clickAdvance: v })} />
        )}
      </Section>
    </div>
  )
}

const inputCls = 'w-full px-2.5 py-2 rounded-md text-[13px]'
const inputStyle = { background: 'var(--input-bg)', color: 'var(--text)', border: '1px solid var(--border)' } as const

function Section({ title, icon, defaultOpen, children }: { title: string; icon: string; defaultOpen?: boolean; children: React.ReactNode }) {
  const [open, setOpen] = useState(!!defaultOpen)
  return (
    <div style={{ borderBottom: '1px solid var(--border)' }}>
      <button onClick={() => setOpen((o) => !o)} className="w-full flex items-center justify-between px-4 py-3">
        <span className="text-[12px] font-bold uppercase tracking-wide" style={{ color: 'var(--text)' }}>
          <span style={{ color: 'var(--primary-ink)', marginRight: 8 }}>{icon}</span>{title}
        </span>
        <span style={{ color: 'var(--text-muted)', transform: open ? 'rotate(180deg)' : 'none', transition: 'transform .2s' }}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="m6 9 6 6 6-6" /></svg>
        </span>
      </button>
      {open && <div className="px-4 pb-4 pt-0.5 flex flex-col gap-3.5">{children}</div>}
    </div>
  )
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-[11px] font-semibold" style={{ color: 'var(--text-muted)' }}>{label}</span>
      {children}
    </label>
  )
}

function Segmented({ value, options, onChange }: { value: string; options: { value: string; label: string; disabled?: boolean }[]; onChange: (v: string) => void }) {
  return (
    <div className="flex gap-1 p-1 rounded-md" style={{ background: 'var(--surface)' }}>
      {options.map((o) => {
        const on = o.value === value
        return (
          <button
            key={o.value}
            onClick={() => !o.disabled && onChange(o.value)}
            disabled={o.disabled}
            className="flex-1 py-1.5 rounded text-[12px] font-semibold disabled:opacity-40"
            style={{ background: on ? 'var(--panel)' : 'transparent', color: on ? 'var(--text)' : 'var(--text-muted)', boxShadow: on ? 'var(--sh-sm)' : 'none' }}
          >
            {o.label}
          </button>
        )
      })}
    </div>
  )
}

function Slider({ value, min, max, onChange }: { value: number; min: number; max: number; onChange: (v: number) => void }) {
  const pct = ((value - min) / (max - min)) * 100
  return (
    <div className="flex items-center gap-3">
      <input
        type="range"
        min={min}
        max={max}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="flex-1"
        style={{ accentColor: 'var(--primary)' }}
      />
      <span className="text-[12px] font-semibold w-9 text-right" style={{ color: 'var(--text-muted)' }}>{pct >= 0 ? `${value}%` : ''}</span>
    </div>
  )
}

function Toggle({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <button onClick={() => onChange(!checked)} className="flex items-center justify-between text-[13px]" style={{ color: 'var(--text)' }}>
      <span>{label}</span>
      <span className="w-9 h-5 rounded-full relative transition-colors" style={{ background: checked ? 'var(--primary)' : 'var(--border)' }}>
        <span className="absolute top-0.5 w-4 h-4 rounded-full bg-white transition-all" style={{ left: checked ? '18px' : '2px' }} />
      </span>
    </button>
  )
}
