'use client'

import { useRef, useState } from 'react'
import { startPointerDrag } from '@/components/studio/editor/trackDrag'
import type { User } from '@supabase/supabase-js'
import { useTranslation } from 'react-i18next'
import type { Demo, DemoListItem, IntroCard, ExitCard, ExitCardCta, PageLayout, LibraryAsset } from '@/lib/studio/types'
import { DEFAULT_PAGE_BG } from '@/lib/studio/types'
import PageHero from '@/components/studio/player/PageHero'
import LibraryImagePicker from '@/components/studio/editor/LibraryImagePicker'
import EditableText from '@/components/studio/EditableText'

type Mode = 'intro' | 'outro'
type PagePatch = Partial<IntroCard> & Partial<ExitCard>

const PAGE_BACKGROUNDS = ['#14213D', '#FA7A05', '#0d9488', '#F4F5F7', 'linear-gradient(135deg,#14213D,#FA7A05)']
const PAGE_LAYOUTS: { id: PageLayout; key: string }[] = [
  { id: 'split', key: 'studio.layoutSplit' },
  { id: 'stacked', key: 'studio.layoutStacked' },
  { id: 'centered', key: 'studio.layoutCentered' },
  { id: 'split-right', key: 'studio.layoutSplitRight' },
]

// Live preview of the Intro (welcome) or Outro (exit) page, shown on the canvas
// when the matching rail card is selected. Uses the same PageHero as the player.
// In editable mode the title, body and button label can be edited in place.
export function PagePreview({
  mode,
  demo,
  editable,
  onUpdateIntro,
  onUpdateOutro,
}: {
  mode: Mode
  demo: Demo
  editable?: boolean
  onUpdateIntro?: (patch: Partial<IntroCard>) => void
  onUpdateOutro?: (patch: Partial<ExitCard>) => void
}) {
  const { t } = useTranslation()
  const isIntro = mode === 'intro'
  const page = (isIntro ? demo.intro : demo.outro) ?? {}
  const introLabel = demo.intro?.buttonLabel?.trim() || t('studio.startTour')
  const outroLabel = demo.outro?.cta?.label?.trim() || t('studio.nextDemo')
  const buttonPlaceholder = isIntro ? t('studio.startTour') : t('studio.nextDemo')
  const buttonValue = (isIntro ? demo.intro?.buttonLabel : demo.outro?.cta?.label) ?? ''

  const onButtonLabelChange = (v: string) =>
    isIntro
      ? onUpdateIntro?.({ buttonLabel: v })
      : onUpdateOutro?.({ cta: { ...(demo.outro?.cta ?? {}), label: v } })

  const accent = demo.style?.color || undefined

  const button = editable ? (
    <span className="inline-flex items-center gap-1 px-4 py-2.5 rounded-lg text-[13px] font-bold text-white" style={{ background: accent || 'var(--primary)', boxShadow: 'var(--sh-primary)' }}>
      <EditableText value={buttonValue} onChange={onButtonLabelChange} placeholder={buttonPlaceholder} fullWidth={false} className="text-[13px] font-bold" />
      <span>→</span>
    </span>
  ) : (
    <span className="inline-flex items-center px-4 py-2.5 rounded-lg text-[13px] font-bold text-white" style={{ background: accent || 'var(--primary)', boxShadow: 'var(--sh-primary)' }}>
      {(isIntro ? introLabel : outroLabel)} →
    </span>
  )

  const update = (patch: PagePatch) => (isIntro ? onUpdateIntro?.(patch) : onUpdateOutro?.(patch))
  const wrapRef = useRef<HTMLDivElement>(null)

  // Corner drag: resize the card (stored in px on the page so the player matches).
  const startResize = (e: React.PointerEvent, cx: 1 | -1, cy: 1 | -1) => {
    e.preventDefault()
    e.stopPropagation()
    const hero = wrapRef.current?.querySelector('[data-page-hero]') as HTMLElement | null
    if (!hero) return
    const r = hero.getBoundingClientRect()
    const startX = e.clientX
    const startY = e.clientY
    const clampN = (v: number, lo: number, hi: number) => Math.min(Math.max(v, lo), hi)
    startPointerDrag(e, {
      onMove: (ev) => {
        update({
          cardW: Math.round(clampN(r.width + cx * (ev.clientX - startX) * 2, 420, 1400)),
          cardH: Math.round(clampN(r.height + cy * (ev.clientY - startY) * 2, 300, 1000)),
        })
      },
    })
  }

  const corners: Array<{ cx: 1 | -1; cy: 1 | -1; pos: React.CSSProperties; cursor: string }> = [
    { cx: -1, cy: -1, pos: { top: -6, left: -6 }, cursor: 'nwse-resize' },
    { cx: 1, cy: -1, pos: { top: -6, right: -6 }, cursor: 'nesw-resize' },
    { cx: -1, cy: 1, pos: { bottom: -6, left: -6 }, cursor: 'nesw-resize' },
    { cx: 1, cy: 1, pos: { bottom: -6, right: -6 }, cursor: 'nwse-resize' },
  ]

  return (
    <div className="flex items-center justify-center h-full w-full p-10 overflow-auto" style={{ background: 'var(--bg)' }}>
      <div ref={wrapRef} className="relative m-auto">
        <PageHero
          page={page}
          fallbackEyebrow={demo.title}
          titlePlaceholder={isIntro ? t('studio.welcomeTitle') : t('studio.exitTitle')}
          bodyPlaceholder={isIntro ? t('studio.welcomeBody') : t('studio.exitBody')}
          editable={editable}
          onTitleChange={(v) => (isIntro ? onUpdateIntro?.({ title: v }) : onUpdateOutro?.({ title: v }))}
          onBodyChange={(v) => (isIntro ? onUpdateIntro?.({ body: v }) : onUpdateOutro?.({ body: v }))}
          button={button}
          accent={accent}
        />
        {/* Corner resize handles (editor only) */}
        {editable && corners.map((c, i) => (
          <span
            key={i}
            data-resize-corner
            onPointerDown={(e) => startResize(e, c.cx, c.cy)}
            title={t('studio.pageResizeHint')}
            className="absolute z-10 rounded-sm"
            style={{ ...c.pos, width: 12, height: 12, background: '#fff', border: '2px solid var(--primary)', cursor: c.cursor, touchAction: 'none' }}
          />
        ))}
      </div>
    </div>
  )
}

// Right-panel settings for the selected Intro / Outro page.
export function PageSettings({
  mode,
  demo,
  otherDemos,
  user,
  onUpdateIntro,
  onUpdateOutro,
  onUploadMedia,
}: {
  mode: Mode
  demo: Demo
  otherDemos: DemoListItem[]
  user?: User | null
  onUpdateIntro: (patch: Partial<IntroCard>) => void
  onUpdateOutro: (patch: Partial<ExitCard>) => void
  onUploadMedia?: (file: File) => Promise<string>
}) {
  const { t } = useTranslation()
  const intro = demo.intro ?? { enabled: false }
  const outro = demo.outro ?? { enabled: false }
  const isIntro = mode === 'intro'
  const page = isIntro ? intro : outro
  const updatePage = (patch: PagePatch) => (isIntro ? onUpdateIntro(patch) : onUpdateOutro(patch))
  const enabled = !!page.enabled
  const layout: PageLayout = page.layout ?? 'split'
  const background = page.background || DEFAULT_PAGE_BG
  const cta = outro.cta ?? {}
  const ctaType = cta.type ?? 'url'
  const updateCta = (patch: Partial<ExitCardCta>) => onUpdateOutro({ cta: { ...cta, ...patch } })
  const linkable = otherDemos.filter((d) => d.id !== demo.id && d.status === 'published')

  return (
    <div className="flex flex-col">
      <div className="px-4 py-3 flex items-center justify-between" style={{ borderBottom: '1px solid var(--border)' }}>
        <span className="text-[12px] font-bold uppercase tracking-wide" style={{ color: 'var(--text)' }}>{t('studio.pageVisible')}</span>
        <Toggle checked={enabled} onChange={(v) => updatePage({ enabled: v })} />
      </div>

      {/* Layout & theme */}
      <Section title={t('studio.layoutTheme')} defaultOpen>
        <Field label={t('studio.pageLayout')}>
          <div className="grid grid-cols-2 gap-2">
            {PAGE_LAYOUTS.map((o) => {
              const on = layout === o.id
              const reverse = o.id === 'split-right'
              const stacked = o.id === 'stacked'
              const centered = o.id === 'centered'
              return (
                <button
                  key={o.id}
                  onClick={() => updatePage({ layout: o.id })}
                  className="flex flex-col items-center gap-1.5 p-2 rounded-md"
                  style={{ background: on ? 'var(--primary-soft)' : 'var(--bg)', border: `1px solid ${on ? 'var(--primary-border)' : 'var(--border)'}` }}
                >
                  <span className={`w-full h-9 rounded overflow-hidden flex ${stacked ? 'flex-col' : reverse ? 'flex-row-reverse' : ''}`} style={{ background: 'var(--panel-2)' }}>
                    <span style={{ width: centered ? '0%' : stacked ? '100%' : '46%', height: stacked ? '58%' : 'auto', background: '#14213D' }} />
                    <span className="flex-1" style={{ background: centered ? '#14213D' : '#d7dbe3' }} />
                  </span>
                  <span className="text-[11px] font-semibold" style={{ color: on ? 'var(--primary-ink)' : 'var(--text-muted)' }}>{t(o.key)}</span>
                </button>
              )
            })}
          </div>
        </Field>
        <Field label={t('studio.pageAlign')}>
          <div className="flex gap-1 p-1 rounded-md" style={{ background: 'var(--surface)' }}>
            {(['left', 'center', 'right', 'justify'] as const).map((a) => {
              const on = (page.align ?? (layout === 'centered' ? 'center' : 'left')) === a
              const bars: Record<string, number[]> = { left: [100, 70, 85], center: [100, 70, 85], right: [100, 70, 85], justify: [100, 100, 100] }
              const alignSelf = a === 'center' ? 'center' : a === 'right' ? 'flex-end' : 'flex-start'
              return (
                <button
                  key={a}
                  onClick={() => updatePage({ align: a })}
                  aria-label={t(`studio.align_${a}`)}
                  title={t(`studio.align_${a}`)}
                  className="flex-1 py-1.5 rounded flex flex-col items-stretch gap-[3px] px-2"
                  style={{ background: on ? 'var(--panel)' : 'transparent', boxShadow: on ? 'var(--sh-sm)' : 'none' }}
                >
                  {bars[a].map((w, i) => (
                    <span key={i} style={{ height: 2, width: `${w}%`, alignSelf, borderRadius: 2, background: on ? 'var(--primary)' : 'var(--text-dim)' }} />
                  ))}
                </button>
              )
            })}
          </div>
        </Field>
        {layout !== 'centered' && (
          <Field label={t('studio.pageTextShare')}>
            <div className="flex items-center gap-3">
              <input
                type="range"
                min={30}
                max={70}
                value={Math.round((page.textShare ?? (layout === 'stacked' ? 0.58 : 0.48)) * 100)}
                onChange={(e) => updatePage({ textShare: Number(e.target.value) / 100 })}
                className="flex-1"
                style={{ accentColor: 'var(--primary)' }}
              />
              <span className="text-[12px] font-semibold w-10 text-right" style={{ color: 'var(--text-muted)' }}>
                {Math.round((page.textShare ?? (layout === 'stacked' ? 0.58 : 0.48)) * 100)}%
              </span>
            </div>
          </Field>
        )}
        {(page.cardW != null || page.cardH != null) && (
          <button
            onClick={() => updatePage({ cardW: undefined, cardH: undefined })}
            className="self-start text-[12px] font-semibold"
            style={{ color: 'var(--primary-ink)' }}
          >
            {t('studio.pageResetSize')}
          </button>
        )}
        <Field label={t('studio.pageBackground')}>
          <div className="flex gap-2">
            {PAGE_BACKGROUNDS.map((c) => {
              const on = background === c
              return (
                <button
                  key={c}
                  onClick={() => updatePage({ background: c })}
                  className="w-6 h-6 rounded-full"
                  title={t('studio.pageBackground')}
                  style={{ background: c, border: on ? '2px solid var(--text)' : '2px solid var(--border)', outline: on ? '2px solid var(--primary-border)' : 'none', outlineOffset: 1 }}
                />
              )
            })}
          </div>
        </Field>
      </Section>

      {/* Content — real, persisted */}
      <Section title={t('studio.pageContent')} defaultOpen>
        <Field label={t('studio.pageEyebrow')}>
          <input
            className={inputCls}
            style={inputStyle}
            value={page.eyebrow ?? ''}
            placeholder={demo.title}
            onChange={(e) => updatePage({ eyebrow: e.target.value })}
          />
        </Field>
        <Field label={t('studio.pageHeadline')}>
          <input
            className={inputCls}
            style={inputStyle}
            value={(isIntro ? intro.title : outro.title) ?? ''}
            placeholder={isIntro ? t('studio.welcomeTitle') : t('studio.exitTitle')}
            onChange={(e) => (isIntro ? onUpdateIntro({ title: e.target.value }) : onUpdateOutro({ title: e.target.value }))}
          />
        </Field>
        <Field label={t('studio.pageBody')}>
          <textarea
            className={inputCls + ' resize-none'}
            style={inputStyle}
            rows={3}
            value={(isIntro ? intro.body : outro.body) ?? ''}
            placeholder={isIntro ? t('studio.welcomeBody') : t('studio.exitBody')}
            onChange={(e) => (isIntro ? onUpdateIntro({ body: e.target.value }) : onUpdateOutro({ body: e.target.value }))}
          />
        </Field>
      </Section>

      {/* Buttons */}
      <Section title={t('studio.pageButtons')} defaultOpen>
        {isIntro ? (
          <Field label={t('studio.ctaLabel')}>
            <input
              className={inputCls}
              style={inputStyle}
              value={intro.buttonLabel ?? ''}
              placeholder={t('studio.startTour')}
              onChange={(e) => onUpdateIntro({ buttonLabel: e.target.value })}
            />
          </Field>
        ) : (
          <>
            <Field label={t('studio.ctaLabel')}>
              <input
                className={inputCls}
                style={inputStyle}
                value={cta.label ?? ''}
                placeholder={t('studio.nextDemo')}
                onChange={(e) => updateCta({ label: e.target.value })}
              />
            </Field>
            <Field label={t('studio.primaryButton')}>
              <div className="flex gap-1 p-1 rounded-md mb-2" style={{ background: 'var(--surface)' }}>
                {(['url', 'demo'] as const).map((typ) => {
                  const on = ctaType === typ
                  return (
                    <button key={typ} onClick={() => updateCta({ type: typ })} className="flex-1 py-1.5 rounded text-[12px] font-semibold" style={{ background: on ? 'var(--panel)' : 'transparent', color: on ? 'var(--text)' : 'var(--text-muted)', boxShadow: on ? 'var(--sh-sm)' : 'none' }}>
                      {typ === 'url' ? t('studio.ctaTypeUrl') : t('studio.ctaTypeDemo')}
                    </button>
                  )
                })}
              </div>
              {ctaType === 'url' ? (
                <input className={inputCls} style={inputStyle} value={cta.url ?? ''} placeholder={t('studio.ctaUrl')} onChange={(e) => updateCta({ url: e.target.value, type: 'url' })} />
              ) : linkable.length > 0 ? (
                <select className={inputCls} style={inputStyle} value={cta.demoToken ?? ''} onChange={(e) => updateCta({ demoToken: e.target.value || undefined, type: 'demo' })}>
                  <option value="">{t('studio.ctaPickDemo')}</option>
                  {linkable.map((d) => <option key={d.id} value={d.share_token}>{d.title}</option>)}
                </select>
              ) : (
                <p className="text-xs" style={{ color: 'var(--text-muted)' }}>{t('studio.publishToLink')}</p>
              )}
            </Field>
          </>
        )}
      </Section>

      {/* Logo & media — uploads stored via the shared media bucket */}
      <Section title={t('studio.logoMedia')} defaultOpen>
        <Field label={t('studio.pageLogo')}>
          <UploadField value={page.logoUrl} user={user} onUpload={onUploadMedia} onChange={(url) => updatePage({ logoUrl: url })} />
        </Field>
        <Field label={t('studio.pageImage')}>
          <UploadField value={page.imageUrl} user={user} onUpload={onUploadMedia} onChange={(url) => updatePage({ imageUrl: url })} />
        </Field>
      </Section>
    </div>
  )
}

// Compact image upload + preview + remove, reusing the shared media uploader.
// Also offers "From library" to reuse a saved image asset (no re-upload).
function UploadField({
  value,
  user,
  onUpload,
  onChange,
}: {
  value?: string
  user?: User | null
  onUpload?: (file: File) => Promise<string>
  onChange: (url: string | undefined) => void
}) {
  const { t } = useTranslation()
  const fileRef = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [libraryOpen, setLibraryOpen] = useState(false)

  const pick = async (file: File | undefined) => {
    if (!file || !onUpload) return
    setBusy(true)
    try {
      onChange(await onUpload(file))
    } finally {
      setBusy(false)
    }
  }

  const picker = libraryOpen && user ? (
    <LibraryImagePicker
      user={user}
      onPick={(a: LibraryAsset) => { onChange(a.url); setLibraryOpen(false) }}
      onClose={() => setLibraryOpen(false)}
    />
  ) : null

  if (value) {
    return (
      <div className="flex items-center gap-2.5 flex-wrap">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={value} alt="" className="w-12 h-12 rounded-lg object-cover" style={{ border: '1px solid var(--border)' }} />
        <button onClick={() => fileRef.current?.click()} disabled={busy} className="text-[12px] font-semibold" style={{ color: 'var(--primary-ink)' }}>
          {busy ? t('studio.uploadingStep') : t('studio.mediaUploadCta')}
        </button>
        {user && (
          <button onClick={() => setLibraryOpen(true)} className="text-[12px] font-semibold" style={{ color: 'var(--primary-ink)' }}>{t('studio.addStepLibrary')}</button>
        )}
        <button onClick={() => onChange(undefined)} className="text-[12px]" style={{ color: '#dc2626' }}>{t('studio.removeMedia')}</button>
        <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={(e) => pick(e.target.files?.[0])} />
        {picker}
      </div>
    )
  }

  return (
    <>
      <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={(e) => pick(e.target.files?.[0])} />
      <button
        onClick={() => fileRef.current?.click()}
        disabled={busy || !onUpload}
        className="w-full px-4 py-4 rounded-xl text-center disabled:opacity-60"
        style={{ border: '1.5px dashed var(--border)', background: 'var(--surface)', color: 'var(--text-muted)' }}
      >
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="mx-auto mb-1" style={{ color: 'var(--text-dim)' }}><path d="M12 16V4M7 9l5-5 5 5M5 20h14" /></svg>
        <div className="text-[12px] font-semibold" style={{ color: 'var(--text)' }}>{busy ? t('studio.uploadingStep') : t('studio.mediaUploadCta')}</div>
      </button>
      {user && (
        <button onClick={() => setLibraryOpen(true)} className="mt-1.5 w-full text-center text-[12px] font-semibold" style={{ color: 'var(--primary-ink)' }}>
          {t('studio.addStepLibrary')}
        </button>
      )}
      {picker}
    </>
  )
}

const inputCls = 'w-full px-2.5 py-2 rounded-md text-[13px]'
const inputStyle = { background: 'var(--input-bg)', color: 'var(--text)', border: '1px solid var(--border)' } as const

function Section({ title, defaultOpen, children }: { title: string; defaultOpen?: boolean; children: React.ReactNode }) {
  const [open, setOpen] = useState(!!defaultOpen)
  return (
    <div style={{ borderBottom: '1px solid var(--border)' }}>
      <button onClick={() => setOpen((o) => !o)} className="w-full flex items-center justify-between px-4 py-3">
        <span className="text-[12px] font-bold uppercase tracking-wide" style={{ color: 'var(--text)' }}>{title}</span>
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

function Toggle({ checked, onChange }: { checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <button onClick={() => onChange(!checked)} className="w-9 h-5 rounded-full relative transition-colors shrink-0" style={{ background: checked ? 'var(--primary)' : 'var(--border)' }}>
      <span className="absolute top-0.5 w-4 h-4 rounded-full bg-white transition-all" style={{ left: checked ? '18px' : '2px' }} />
    </button>
  )
}
