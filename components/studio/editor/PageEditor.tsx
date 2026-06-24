'use client'

import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { Demo, DemoListItem, IntroCard, ExitCard, ExitCardCta } from '@/lib/studio/types'

type Mode = 'intro' | 'outro'

// Live preview of the Intro (welcome hero) or Outro (exit CTA) page, shown on
// the canvas when the matching rail card is selected.
export function PagePreview({ mode, demo }: { mode: Mode; demo: Demo }) {
  const { t } = useTranslation()
  const intro: Partial<IntroCard> = demo.intro ?? {}
  const outro: Partial<ExitCard> = demo.outro ?? {}

  if (mode === 'intro') {
    return (
      <PageFrame>
        <div className="flex w-full h-full">
          <div className="w-[48%] flex flex-col justify-center gap-4 p-11 text-white" style={{ background: 'linear-gradient(150deg,#14213D,#243a66)' }}>
            <span className="w-10 h-10 rounded-xl" style={{ background: 'var(--primary)' }} />
            <span className="text-[12px] font-bold uppercase tracking-[0.12em]" style={{ color: 'var(--primary-ink)' }}>{demo.title || t('studio.introPage')}</span>
            <span className="text-[30px] font-extrabold leading-tight">{intro.title || t('studio.welcomeTitle')}</span>
            <span className="text-sm leading-relaxed" style={{ color: 'rgba(255,255,255,0.74)' }}>{intro.body || t('studio.welcomeBody')}</span>
            <span className="mt-2 inline-flex items-center gap-2 self-start px-4 py-2.5 rounded-lg text-[13px] font-bold text-white" style={{ background: 'var(--primary)', boxShadow: 'var(--sh-primary)' }}>
              {t('studio.startTour')} →
            </span>
          </div>
          <div className="flex-1 grid place-items-center" style={{ background: 'linear-gradient(135deg,#eef1f6,#dfe4ee)' }}>
            <span className="w-16 h-16 rounded-full grid place-items-center" style={{ background: '#fff', boxShadow: 'var(--sh-lg)', color: 'var(--primary)' }}>
              <svg width="26" height="26" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z" /></svg>
            </span>
          </div>
        </div>
      </PageFrame>
    )
  }

  return (
    <PageFrame>
      <div className="flex flex-col items-center justify-center gap-4 w-full h-full text-center px-16" style={{ background: 'linear-gradient(150deg,#14213D,#243a66)', color: '#fff' }}>
        <span className="w-12 h-12 rounded-xl" style={{ background: 'var(--primary)' }} />
        <span className="text-[30px] font-extrabold leading-tight">{outro.title || t('studio.exitTitle')}</span>
        <span className="text-sm leading-relaxed max-w-md" style={{ color: 'rgba(255,255,255,0.74)' }}>{outro.body || t('studio.exitBody')}</span>
        <span className="mt-2 inline-flex items-center gap-2 px-5 py-3 rounded-lg text-[13px] font-bold text-white" style={{ background: 'var(--primary)', boxShadow: 'var(--sh-primary)' }}>
          {outro.cta?.label || t('studio.nextDemo')} →
        </span>
      </div>
    </PageFrame>
  )
}

function PageFrame({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-center h-full w-full p-10" style={{ background: 'var(--bg)' }}>
      <div className="w-[760px] max-w-full overflow-hidden" style={{ height: 460, borderRadius: 'var(--r-lg)', boxShadow: 'var(--sh-lg)', border: '1px solid var(--panel-border)' }}>
        {children}
      </div>
    </div>
  )
}

// Right-panel settings for the selected Intro / Outro page.
export function PageSettings({
  mode,
  demo,
  otherDemos,
  onUpdateIntro,
  onUpdateOutro,
}: {
  mode: Mode
  demo: Demo
  otherDemos: DemoListItem[]
  onUpdateIntro: (patch: Partial<IntroCard>) => void
  onUpdateOutro: (patch: Partial<ExitCard>) => void
}) {
  const { t } = useTranslation()
  const intro = demo.intro ?? { enabled: false }
  const outro = demo.outro ?? { enabled: false }
  const isIntro = mode === 'intro'
  const enabled = isIntro ? !!intro.enabled : !!outro.enabled
  const cta = outro.cta ?? {}
  const ctaType = cta.type ?? 'url'
  const updateCta = (patch: Partial<ExitCardCta>) => onUpdateOutro({ cta: { ...cta, ...patch } })
  const linkable = otherDemos.filter((d) => d.id !== demo.id && d.status === 'published')
  const [layout, setLayout] = useState('split')

  return (
    <div className="flex flex-col">
      <div className="px-4 py-3 flex items-center justify-between" style={{ borderBottom: '1px solid var(--border)' }}>
        <span className="text-[12px] font-bold uppercase tracking-wide" style={{ color: 'var(--text)' }}>{t('studio.pageSettings')}</span>
        <Toggle checked={enabled} onChange={(v) => (isIntro ? onUpdateIntro({ enabled: v }) : onUpdateOutro({ enabled: v }))} />
      </div>

      {/* Layout & theme — visual scaffold; advanced layout is a Pro/Soon feature */}
      <Section title={t('studio.layoutTheme')} defaultOpen>
        <Field label={t('studio.pageLayout')}>
          <div className="grid grid-cols-2 gap-2">
            {[
              { id: 'split', label: t('studio.layoutSplit') },
              { id: 'stacked', label: t('studio.layoutStacked') },
              { id: 'centered', label: t('studio.layoutCentered') },
              { id: 'split-right', label: t('studio.layoutSplit') + ' →' },
            ].map((o) => {
              const on = layout === o.id
              return (
                <button
                  key={o.id}
                  onClick={() => setLayout(o.id)}
                  className="flex flex-col items-center gap-1.5 p-2 rounded-md"
                  style={{ background: on ? 'var(--primary-soft)' : 'var(--bg)', border: `1px solid ${on ? 'var(--primary-border)' : 'var(--border)'}` }}
                >
                  <span className="w-full h-9 rounded overflow-hidden flex" style={{ background: 'var(--panel-2)' }}>
                    <span style={{ width: o.id === 'centered' ? '0%' : '46%', background: '#14213D' }} />
                    <span className="flex-1" style={{ background: '#d7dbe3' }} />
                  </span>
                  <span className="text-[11px] font-semibold" style={{ color: 'var(--text-muted)' }}>{o.label}</span>
                </button>
              )
            })}
          </div>
        </Field>
        <Field label={t('studio.pageBackground')}>
          <div className="flex gap-2">
            {['#14213D', '#FA7A05', '#0d9488', '#F4F5F7', 'linear-gradient(135deg,#14213D,#FA7A05)'].map((c, i) => (
              <span key={i} className="w-6 h-6 rounded-full" style={{ background: c, border: i === 0 ? '2px solid var(--text)' : '2px solid var(--border)' }} />
            ))}
          </div>
        </Field>
      </Section>

      {/* Content — real, persisted */}
      <Section title={t('studio.pageContent')} defaultOpen>
        <Field label={t('studio.pageEyebrow')}>
          <input className={inputCls} style={inputStyle} value={demo.title} readOnly />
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
          <Field label={t('studio.primaryButton')}>
            <input className={inputCls} style={inputStyle} value={t('studio.startTour')} readOnly />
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

      {/* Logo & media — upload is a Soon feature */}
      <Section title={t('studio.logoMedia')} defaultOpen>
        <div className="px-4 py-5 rounded-xl text-center" style={{ border: '1.5px dashed var(--border)', background: 'var(--surface)', color: 'var(--text-muted)' }}>
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="mx-auto mb-1.5" style={{ color: 'var(--text-dim)' }}><path d="M12 16V4M7 9l5-5 5 5M5 20h14" /></svg>
          <div className="text-[12px] font-medium">{t('studio.uploadLogo')}</div>
          <div className="text-[11px] mt-0.5 inline-flex items-center gap-1.5" style={{ color: 'var(--text-dim)' }}>
            {t('studio.uploadHint')}
            <span className="text-[9px] font-bold uppercase tracking-wide px-1.5 py-0.5 rounded-full" style={{ background: 'var(--surface)', border: '1px solid var(--border)' }}>{t('studio.soon')}</span>
          </div>
        </div>
      </Section>
    </div>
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
