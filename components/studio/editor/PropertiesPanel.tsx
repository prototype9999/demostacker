'use client'

import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { ArrowDir, ArrowLook, CardTextSize, Demo, DemoStep, StepElement, ElementCard, ElementType } from '@/lib/studio/types'
import { elementKind, isRegionElement } from '@/lib/studio/types'
import PositionPicker from './PositionPicker'

export const COLORS = ['#FA7A05', '#14213D', '#0d9488', '#e11d48', '#7c3aed']
export const STYLES: NonNullable<StepElement['beaconStyle']>[] = ['pulse', 'solid', 'outline']
const clamp = (v: number, lo: number, hi: number) => Math.min(Math.max(v, lo), hi)

// Maps the 4 Type-toggle labels to concrete element `type` values.
const TYPE_MAP: Record<string, ElementType> = { hotspot: 'hotspot', tooltip: 'tooltip', arrow: 'arrow', text: 'textModal', media: 'mediaModal' }

// Right-panel inspector for annotation (step) mode. Collapsible Step / Element /
// (Media / Content) / Card / Interaction sections that adapt to the selected
// element's type. (Demo-level settings live in the top bar's gear dialog.)
export default function PropertiesPanel({
  demo,
  step,
  steps,
  selectedElementId,
  onChangeStep,
  onSelectElement,
  onUploadMedia,
  onPickFromLibrary,
}: {
  demo: Demo
  step: DemoStep | undefined
  /** All steps in the demo — used by Clone Mode's "Navigate to screen" picker. */
  steps?: DemoStep[]
  selectedElementId: string | null
  onChangeStep: (step: DemoStep) => void
  onSelectElement: (id: string | null) => void
  onUploadMedia?: (file: File) => Promise<string>
  /** Open the host's Library media picker for the selected media modal. */
  onPickFromLibrary?: () => void
}) {
  const { t } = useTranslation()
  // Clone Mode (internal `replica`): hotspots connect screens via a target step.
  const clone = demo.demo_type === 'replica'
  const element = step?.hotspots.find((h) => h.id === selectedElementId)
  const kind = element ? elementKind(element) : null
  const isRegion = element ? isRegionElement(element) : false
  const isModal = kind === 'mediaModal' || kind === 'textModal'

  const updateElement = (patch: Partial<StepElement>) => {
    if (!step || !element) return
    onChangeStep({ ...step, hotspots: step.hotspots.map((h) => (h.id === element.id ? { ...h, ...patch } as StepElement : h)) })
  }
  const updateCard = (patch: Partial<ElementCard>) => {
    if (!element) return
    updateElement({ card: { ...(element.card ?? {}), ...patch } })
  }
  const updateModal = (patch: Partial<NonNullable<StepElement['modal']>>) => {
    if (!element) return
    updateElement({ modal: { ...(element.modal ?? {}), ...patch } })
  }

  // Convert the selected element to a different type, seeding the fields it needs.
  const convert = (label: string) => {
    if (!element) return
    const target = TYPE_MAP[label]
    const patch: Partial<StepElement> = { type: target }
    if (target === 'tooltip' && !element.card) patch.card = { showNext: false }
    if (target === 'arrow' && !element.arrowDir) patch.arrowDir = 'se'
    if ((target === 'textModal' || target === 'mediaModal') && !element.modal) patch.modal = { button: t('studio.done') }
    if (target === 'mediaModal' && !element.media) patch.media = { kind: 'image', fill: 100 }
    updateElement(patch)
  }

  const currentTypeLabel = kind === 'textModal' ? 'text' : kind === 'mediaModal' ? 'media' : (kind ?? 'hotspot')

  return (
    <div className="flex flex-col">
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
      <Section title={`${t('studio.propElement')}${kind ? ` · ${t(typeKey(kind))}` : ''}`} icon="◎" defaultOpen>
        {!step ? null : !element ? (
          <p className="text-xs" style={{ color: 'var(--text-muted)' }}>{t('studio.drawHint')}</p>
        ) : (
          <>
            <Field label={t('studio.elementType')}>
              <Segmented
                value={currentTypeLabel}
                columns={3}
                options={[
                  { value: 'hotspot', label: t('studio.elemHotspot') },
                  { value: 'tooltip', label: t('studio.elemTooltip') },
                  { value: 'arrow', label: t('studio.elemArrow') },
                  { value: 'text', label: t('studio.typeText') },
                  { value: 'media', label: t('studio.typeMedia') },
                ]}
                onChange={convert}
              />
            </Field>

            {isRegion && (
              <>
                {/* Beacon style drives the big dot — tooltips have none. */}
                {kind === 'hotspot' && (
                  <Field label={t('studio.beaconStyle')}>
                    <StylePicker value={element.beaconStyle ?? demo.style?.beaconStyle ?? 'pulse'} accent={element.color ?? demo.style?.color ?? '#FA7A05'} onChange={(v) => updateElement({ beaconStyle: v })} />
                  </Field>
                )}
                <Field label={t('studio.beaconColor')}>
                  <Swatches value={element.color ?? demo.style?.color ?? '#FA7A05'} onChange={(c) => updateElement({ color: c })} />
                </Field>
                {kind === 'arrow' && (
                  <>
                    <Field label={t('studio.arrowType')}>
                      <ArrowLookPicker value={element.arrowLook ?? 'solid'} accent={element.color ?? demo.style?.color ?? '#FA7A05'} onChange={(v) => updateElement({ arrowLook: v })} />
                    </Field>
                    <Field label={t('studio.arrowDirection')}>
                      <DirPicker value={element.arrowDir ?? 'se'} onChange={(d) => updateElement({ arrowDir: d })} />
                    </Field>
                    <Field label={t('studio.arrowStyle')}>
                      <Segmented
                        value={element.arrowStyle ?? 'straight'}
                        options={[
                          { value: 'straight', label: t('studio.arrowStraight') },
                          { value: 'curved', label: t('studio.arrowCurved') },
                        ]}
                        onChange={(v) => updateElement({ arrowStyle: v as 'straight' | 'curved' })}
                      />
                    </Field>
                  </>
                )}
                {kind !== 'arrow' && (
                  <>
                    <Field label={t('studio.beaconSize')}>
                      <Slider
                        value={Math.round(element.w * 100)}
                        min={3}
                        max={60}
                        onChange={(v) => {
                          const newW = v / 100
                          const ratio = element.h / element.w
                          const cx = element.x + element.w / 2
                          const cy = element.y + element.h / 2
                          const newH = clamp(newW * ratio, 0.02, 1)
                          updateElement({ w: newW, h: newH, x: clamp(cx - newW / 2, 0, 1 - newW), y: clamp(cy - newH / 2, 0, 1 - newH) })
                        }}
                      />
                    </Field>
                    <Field label={t('studio.hotspotLabel')}>
                      <input className={inputCls} style={inputStyle} value={element.label ?? ''} onChange={(e) => updateElement({ label: e.target.value })} placeholder={t('studio.hotspotLabel')} />
                    </Field>
                  </>
                )}
              </>
            )}

            {isModal && (
              <Field label={t('studio.beaconColor')}>
                <Swatches value={element.color ?? demo.style?.color ?? '#FA7A05'} onChange={(c) => updateElement({ color: c })} />
              </Field>
            )}

            {/* Video Mix: time-bind the element to a window of the clip (replaces
                the old separate "callout" concept — any element can be timed). */}
            {step.media_kind === 'clip' && (
              <div className="pt-1 mt-1" style={{ borderTop: '1px solid var(--border)' }}>
                <div className="mb-2">
                  <Toggle
                    label={t('studio.vmTimeOnClip')}
                    checked={element.at != null || element.duration != null}
                    onChange={(v) => updateElement(v ? { at: element.at ?? 0, duration: element.duration ?? 3 } : { at: undefined, duration: undefined })}
                  />
                </div>
                {(element.at != null || element.duration != null) && (
                  <div className="flex items-center gap-2.5">
                    <Field label={t('studio.vmAppearsAt')}>
                      <input className={inputCls} style={inputStyle} value={String(element.at ?? 0)} onChange={(e) => updateElement({ at: parseFloat(e.target.value) || 0 })} />
                    </Field>
                    <Field label={t('studio.vmDuration')}>
                      <input className={inputCls} style={inputStyle} value={String(element.duration ?? 0)} onChange={(e) => updateElement({ duration: parseFloat(e.target.value) || 0 })} />
                    </Field>
                  </div>
                )}
              </div>
            )}
          </>
        )}
      </Section>

      {/* Highlight (region elements): spotlight brackets + backdrop dim.
          Arrows ARE the highlight, so they only offer the backdrop. */}
      {isRegion && element && (
        <Section title={t('studio.highlightSection')} icon="◉" defaultOpen>
          {kind !== 'arrow' && (
            <Toggle label={t('studio.spotlight')} checked={element.spotlight ?? true} onChange={(v) => updateElement({ spotlight: v })} />
          )}
          <Toggle label={t('studio.backdrop')} checked={element.backdrop ?? false} onChange={(v) => updateElement({ backdrop: v })} />
        </Section>
      )}

      {/* Media (media modal only) */}
      {isModal && kind === 'mediaModal' && element && (
        <Section title={t('studio.mediaTab')} icon="▣" defaultOpen>
          <MediaEditor
            media={element.media ?? { kind: 'image', fill: 100 }}
            onChange={(m) => updateElement({ media: m })}
            onUploadMedia={onUploadMedia}
            onPickFromLibrary={onPickFromLibrary}
          />
        </Section>
      )}

      {/* Content (modal types) */}
      {isModal && element && (
        <Section title={t('studio.pageContent')} icon="¶" defaultOpen>
          <Field label={t('studio.cardTitle')}>
            <input className={inputCls} style={inputStyle} value={element.modal?.title ?? ''} onChange={(e) => updateModal({ title: e.target.value })} placeholder={t('studio.yourTitleHere')} />
          </Field>
          <Field label={t('studio.cardContent')}>
            <textarea className={inputCls + ' resize-none'} style={inputStyle} rows={3} value={element.modal?.body ?? ''} onChange={(e) => updateModal({ body: e.target.value })} placeholder={t('studio.explainBenefit')} />
          </Field>
          <Field label={t('studio.cardButtonLabel')}>
            <input className={inputCls} style={inputStyle} value={element.modal?.button ?? ''} onChange={(e) => updateModal({ button: e.target.value })} placeholder={t('studio.done')} />
          </Field>
        </Section>
      )}

      {/* Card (region only) */}
      {isRegion && (
        <Section title={t('studio.propCard')} icon="▭" defaultOpen>
          {!element ? null : (
            <>
              {!element.card ? (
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
                </>
              )}
              {/* Placement + card behaviour, shared by hotspot and tooltip.
                  Writing through updateCard seeds the card object when it
                  doesn't exist yet. */}
              <Field label={t('studio.cardPosition')}>
                <PositionPicker
                  value={element.card?.placement ?? 'auto'}
                  manual={element.card?.x != null && element.card?.y != null}
                  onChange={(p) => updateCard({ placement: p === 'auto' ? undefined : p, x: undefined, y: undefined })}
                />
              </Field>
              <Field label={t('studio.cardTextSize')}>
                <Segmented
                  value={element.card?.textSize ?? 'medium'}
                  options={[
                    { value: 'small', label: t('studio.sizeSmall') },
                    { value: 'medium', label: t('studio.sizeMedium') },
                    { value: 'large', label: t('studio.sizeLarge') },
                  ]}
                  onChange={(v) => updateCard({ textSize: v === 'medium' ? undefined : (v as CardTextSize) })}
                />
              </Field>
              {/* One stack for every on/off behaviour so nothing is scattered.
                  Click-to-advance lives on the element (region click), the rest
                  on the card — updateCard seeds the card when needed. */}
              <Toggle label={t('studio.showNextButton')} checked={element.card?.showNext ?? false} onChange={(v) => updateCard({ showNext: v })} />
              {!clone && (
                <Toggle label={t('studio.clickToAdvance')} checked={element.clickAdvance ?? false} onChange={(v) => updateElement({ clickAdvance: v })} />
              )}
              {/* Clip steps only: gate playback while the element is visible. */}
              {step?.media_kind === 'clip' && (
                <>
                  <Toggle label={t('studio.pauseVideo')} checked={element.pauseClip ?? false} onChange={(v) => updateElement({ pauseClip: v })} />
                  <p className="text-[11px] -mt-2" style={{ color: 'var(--text-muted)' }}>{t('studio.pauseVideoHint')}</p>
                </>
              )}
              <Toggle label={t('studio.hidePointer')} checked={element.card?.hidePointer ?? false} onChange={(v) => updateCard({ hidePointer: v })} />
              <Toggle label={t('studio.showStepNumber')} checked={element.card?.stepNumber ?? false} onChange={(v) => updateCard({ stepNumber: v })} />
              <Toggle label={t('studio.backArrowToggle')} checked={element.card?.backArrow ?? false} onChange={(v) => updateCard({ backArrow: v })} />
              <Toggle label={t('studio.hideTextOnMouseOut')} checked={element.card?.hideOnMouseOut ?? false} onChange={(v) => updateCard({ hideOnMouseOut: v })} />
              {element.card && (
                <button onClick={() => updateElement({ card: undefined })} className="text-xs text-left" style={{ color: 'var(--text-muted)' }}>✕ {t('studio.removeElement')}</button>
              )}
            </>
          )}
        </Section>
      )}

      {/* Interaction — Clone Mode only. For regular demos the click-to-advance
          toggle sits in the Card section's behaviour stack instead. */}
      {isRegion && clone && (
        <Section title={t('studio.propInteraction')} icon="⟳" defaultOpen>
          {element && (
            <Field label={t('studio.navigateToScreen')}>
              <select
                className={inputCls}
                style={inputStyle}
                value={element.target ?? ''}
                onChange={(e) => updateElement({ target: e.target.value || undefined })}
              >
                <option value="">{t('studio.navigateNone')}</option>
                {(steps ?? []).map((s, i) => (
                  <option key={s.id} value={s.id} disabled={s.id === step?.id}>
                    {`${i + 1}. ${s.title || t('studio.untitledScreen', { n: i + 1 })}`}
                  </option>
                ))}
              </select>
            </Field>
          )}
        </Section>
      )}
    </div>
  )
}

function typeKey(kind: ElementType): string {
  return {
    hotspot: 'studio.elemHotspot',
    arrow: 'studio.elemArrow',
    tooltip: 'studio.elemTooltip',
    mediaModal: 'studio.elemMediaModal',
    textModal: 'studio.elemTextModal',
    leadForm: 'studio.elemLeadForm',
  }[kind]
}

const inputCls = 'w-full px-2.5 py-2 rounded-md text-[13px]'
const inputStyle = { background: 'var(--input-bg)', color: 'var(--text)', border: '1px solid var(--border)' } as const

// ── Media editor (Image / Video tabs, URL + real upload + fill) ──────────────
function MediaEditor({
  media,
  onChange,
  onUploadMedia,
  onPickFromLibrary,
}: {
  media: NonNullable<StepElement['media']>
  onChange: (m: NonNullable<StepElement['media']>) => void
  onUploadMedia?: (file: File) => Promise<string>
  onPickFromLibrary?: () => void
}) {
  const { t } = useTranslation()
  const fileRef = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const isImage = media.kind === 'image'

  const pickFile = async (file: File | undefined) => {
    if (!file || !onUploadMedia) return
    setBusy(true)
    try {
      const url = await onUploadMedia(file)
      onChange({ ...media, url })
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <Segmented
        value={media.kind}
        options={[{ value: 'image', label: t('studio.mediaImage') }, { value: 'video', label: t('studio.mediaVideo') }]}
        onChange={(v) => onChange({ ...media, kind: v as 'image' | 'video' })}
      />

      <input
        ref={fileRef}
        type="file"
        accept={isImage ? 'image/*' : 'video/*'}
        className="hidden"
        onChange={(e) => pickFile(e.target.files?.[0])}
      />
      <button
        onClick={() => fileRef.current?.click()}
        disabled={busy || !onUploadMedia}
        className="w-full px-4 py-5 rounded-xl text-center disabled:opacity-60"
        style={{ border: '1.5px dashed var(--border)', background: 'var(--surface)', color: 'var(--text-muted)' }}
      >
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="mx-auto mb-1.5" style={{ color: 'var(--text-dim)' }}><path d="M12 16V4M7 9l5-5 5 5M5 20h14" /></svg>
        <div className="text-[12.5px] font-semibold" style={{ color: 'var(--text)' }}>{busy ? t('studio.uploadingStep') : t('studio.mediaUploadCta')}</div>
        <div className="text-[11px] mt-0.5">{isImage ? t('studio.mediaImageHint') : t('studio.mediaVideoHint')}</div>
      </button>

      {onPickFromLibrary && (
        <button
          onClick={onPickFromLibrary}
          className="w-full px-3 py-2 rounded-md text-sm font-medium text-left"
          style={{ background: 'var(--bg)', color: 'var(--primary-ink)', border: '1px dashed var(--border)' }}
        >
          ▤ {t('studio.chooseFromLibrary')}
        </button>
      )}

      <Field label={t('studio.addViaUrl')}>
        <input className={inputCls + ' mono'} style={inputStyle} value={media.url ?? ''} onChange={(e) => onChange({ ...media, url: e.target.value })} placeholder={t('studio.pasteUrl')} />
      </Field>
      {!isImage && <p className="text-[11px] -mt-1" style={{ color: 'var(--text-dim)' }}>{t('studio.videoUrlHint')}</p>}

      <Field label={t('studio.mediaFit')}>
        <Segmented
          value={media.fit ?? 'cover'}
          options={[{ value: 'cover', label: t('studio.fitCover') }, { value: 'contain', label: t('studio.fitContain') }]}
          onChange={(v) => onChange({ ...media, fit: v as 'cover' | 'contain' })}
        />
      </Field>

      {isImage && (
        <Field label={t('studio.imageFill')}>
          <Slider value={Math.round(media.fill ?? 100)} min={50} max={150} onChange={(v) => onChange({ ...media, fill: v })} />
        </Field>
      )}

      <div className="flex items-center gap-1.5 text-[12px]" style={{ color: 'var(--text-muted)' }}>
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 3l1.5 4.5L18 9l-4.5 1.5L12 15l-1.5-4.5L6 9l4.5-1.5z" /></svg>
        {t('studio.orGenerateAi')}
        <span className="text-[9px] font-bold uppercase tracking-wide px-1.5 py-0.5 rounded-full" style={{ background: 'var(--surface)', color: 'var(--text-dim)', border: '1px solid var(--border)' }}>{t('studio.soon')}</span>
      </div>
    </>
  )
}

// ── Shared controls ──────────────────────────────────────────────────────────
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

function Segmented({ value, options, onChange, columns }: { value: string; options: { value: string; label: string; disabled?: boolean }[]; onChange: (v: string) => void; columns?: number }) {
  return (
    <div
      className={columns ? 'grid gap-1 p-1 rounded-md' : 'flex gap-1 p-1 rounded-md'}
      style={{ background: 'var(--surface)', ...(columns ? { gridTemplateColumns: `repeat(${columns}, 1fr)` } : {}) }}
    >
      {options.map((o) => {
        const on = o.value === value
        return (
          <button
            key={o.value}
            onClick={() => !o.disabled && onChange(o.value)}
            disabled={o.disabled}
            className={`${columns ? '' : 'flex-1 '}py-1.5 rounded text-[12px] font-semibold disabled:opacity-40 truncate px-1`}
            style={{ background: on ? 'var(--panel)' : 'transparent', color: on ? 'var(--text)' : 'var(--text-muted)', boxShadow: on ? 'var(--sh-sm)' : 'none' }}
          >
            {o.label}
          </button>
        )
      })}
    </div>
  )
}

// 4-way diagonal picker for an arrow's head direction.
function DirPicker({ value, onChange }: { value: ArrowDir; onChange: (d: ArrowDir) => void }) {
  const DIRS: { d: ArrowDir; rot: number }[] = [
    { d: 'nw', rot: 225 },
    { d: 'ne', rot: 315 },
    { d: 'sw', rot: 135 },
    { d: 'se', rot: 45 },
  ]
  return (
    <div className="grid grid-cols-4 gap-2">
      {DIRS.map(({ d, rot }) => (
        <button
          key={d}
          onClick={() => onChange(d)}
          aria-label={d}
          aria-pressed={value === d}
          className="py-2 rounded-lg grid place-items-center"
          style={{
            background: value === d ? 'var(--primary-soft)' : 'var(--bg)',
            border: `1px solid ${value === d ? 'var(--primary-border)' : 'var(--border)'}`,
          }}
        >
          <svg
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
            style={{ transform: `rotate(${rot}deg)`, color: value === d ? 'var(--primary-ink)' : 'var(--text)' }}
          >
            <path d="M5 12h14M13 6l6 6-6 6" />
          </svg>
        </button>
      ))}
    </div>
  )
}

// 2×2 arrow-look picker (Solid / Pulse / Hollow / Draw in) with mini arrow
// icons, mirroring the hotspot's StylePicker.
function ArrowLookPicker({ value, accent, onChange }: { value: ArrowLook; accent: string; onChange: (v: ArrowLook) => void }) {
  const { t } = useTranslation()
  const LOOKS: { v: ArrowLook; label: string }[] = [
    { v: 'solid', label: t('studio.arrowSolid') },
    { v: 'pulse', label: t('studio.arrowPulse') },
    { v: 'hollow', label: t('studio.arrowHollow') },
    { v: 'draw', label: t('studio.arrowDraw') },
  ]
  // Shared shaft+head geometry pointing NE; the head triangle is what varies.
  const headTri = 'M17 1 L11.5 3 L15 6.5 Z'
  const icon = (v: ArrowLook) => (
    <svg width="18" height="18" viewBox="0 0 18 18" fill="none" aria-hidden>
      {v === 'pulse' && <circle cx="14.5" cy="3.5" r="6" fill={accent} opacity="0.22" />}
      <path
        d="M2 16 L13 5"
        stroke={accent}
        strokeWidth="2"
        strokeLinecap="round"
        strokeDasharray={v === 'draw' ? '3 2.4' : undefined}
      />
      <path d={headTri} fill={v === 'hollow' ? 'none' : accent} stroke={accent} strokeWidth={v === 'hollow' ? 1.6 : 0} strokeLinejoin="round" />
    </svg>
  )
  return (
    <div className="grid grid-cols-2 gap-2">
      {LOOKS.map(({ v, label }) => {
        const on = v === value
        return (
          <button
            key={v}
            onClick={() => onChange(v)}
            aria-pressed={on}
            className="flex flex-col items-center gap-1.5 py-2.5 rounded-lg"
            style={{ background: on ? 'var(--primary-soft)' : 'var(--bg)', border: `1px solid ${on ? 'var(--primary-border)' : 'var(--border)'}` }}
          >
            {icon(v)}
            <span className="text-[11px] font-semibold" style={{ color: on ? 'var(--primary-ink)' : 'var(--text-muted)' }}>{label}</span>
          </button>
        )
      })}
    </div>
  )
}

// Pulse / Solid / Outline picker with little dot icons.
export function StylePicker({ value, accent, onChange }: { value: 'pulse' | 'solid' | 'outline'; accent: string; onChange: (v: 'pulse' | 'solid' | 'outline') => void }) {
  const { t } = useTranslation()
  const labels: Record<typeof STYLES[number], string> = { pulse: t('studio.styPulse'), solid: t('studio.stySolid'), outline: t('studio.styOutline') }
  return (
    <div className="grid grid-cols-3 gap-2">
      {STYLES.map((s) => {
        const on = s === value
        return (
          <button
            key={s}
            onClick={() => onChange(s)}
            className="flex flex-col items-center gap-2 py-3 rounded-lg"
            style={{ background: on ? 'var(--primary-soft)' : 'var(--bg)', border: `1px solid ${on ? 'var(--primary-border)' : 'var(--border)'}` }}
          >
            <span className="grid place-items-center" style={{ width: 22, height: 22 }}>
              {s === 'pulse' && (
                <span className="relative grid place-items-center" style={{ width: 22, height: 22 }}>
                  <span className="absolute rounded-full" style={{ inset: 0, background: accent, opacity: 0.25 }} />
                  <span className="rounded-full" style={{ width: 11, height: 11, background: accent }} />
                </span>
              )}
              {s === 'solid' && <span className="rounded-full" style={{ width: 13, height: 13, background: accent }} />}
              {s === 'outline' && <span className="rounded-full" style={{ width: 13, height: 13, border: `2.5px solid ${accent}` }} />}
            </span>
            <span className="text-[11px] font-semibold" style={{ color: on ? 'var(--primary-ink)' : 'var(--text-muted)' }}>{labels[s]}</span>
          </button>
        )
      })}
    </div>
  )
}

export function Swatches({ value, onChange, colors = COLORS }: { value: string; onChange: (c: string) => void; colors?: string[] }) {
  return (
    <div className="flex items-center gap-2">
      {colors.map((c) => {
        const on = value.toLowerCase() === c.toLowerCase()
        return (
          <button
            key={c}
            onClick={() => onChange(c)}
            className="w-6 h-6 rounded-full"
            style={{ background: c, border: on ? '2px solid var(--text)' : '2px solid transparent', boxShadow: on ? '0 0 0 2px var(--bg) inset' : 'none' }}
            aria-label={c}
          />
        )
      })}
      <span className="mono text-[11px] ml-auto" style={{ color: 'var(--text-dim)' }}>{value.toUpperCase()}</span>
    </div>
  )
}

function Slider({ value, min, max, onChange }: { value: number; min: number; max: number; onChange: (v: number) => void }) {
  return (
    <div className="flex items-center gap-3">
      <input type="range" min={min} max={max} value={value} onChange={(e) => onChange(Number(e.target.value))} className="flex-1" style={{ accentColor: 'var(--primary)' }} />
      <span className="text-[12px] font-semibold w-10 text-right" style={{ color: 'var(--text-muted)' }}>{value}{max <= 60 ? '%' : '%'}</span>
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
