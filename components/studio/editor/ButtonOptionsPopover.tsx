'use client'

import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { CtaAction, CtaConfig, SectionMeta } from '@/lib/studio/types'
import { COLORS } from './PropertiesPanel'

// White first: the most common button-text colour, absent from the brand set.
const CTA_COLORS = ['#FFFFFF', ...COLORS]

/**
 * In-canvas options popup for a CTA button (modal button or card "Next"):
 * label, go-to action, and styling essentials. Positioned by the caller with
 * in-flow absolute CSS so it inherits the editors' canvas scale transform —
 * never measured with getBoundingClientRect. Works on a local draft; Apply
 * commits once, so undo history gets a single entry.
 */
export default function ButtonOptionsPopover({
  value,
  defaultLabel,
  stepIsClip,
  sections,
  onApply,
  onClose,
  className,
}: {
  value: CtaConfig | undefined
  /** Placeholder for the text field (the button's current default label). */
  defaultLabel: string
  /** Offers the "Continue video" action only where it means something. */
  stepIsClip: boolean
  sections: SectionMeta[]
  onApply: (cta: CtaConfig) => void
  onClose: () => void
  className?: string
}) {
  const { t } = useTranslation()
  const [draft, setDraft] = useState<CtaConfig>(() => ({ ...(value ?? {}) }))
  const action: CtaAction = draft.action ?? (stepIsClip ? 'continue' : 'next')

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const apply = () => {
    const label = draft.label?.trim()
    onApply({
      ...draft,
      label: label || undefined,
      action,
      url: action === 'url' ? draft.url?.trim() || undefined : undefined,
      sectionId: action === 'chapter' ? draft.sectionId : undefined,
    })
    onClose()
  }

  const stop = (e: React.SyntheticEvent) => e.stopPropagation()
  const radio = (a: CtaAction, label: string, disabled?: boolean) => (
    <label className={`flex items-center gap-2 text-[12.5px] ${disabled ? 'opacity-50' : 'cursor-pointer'}`} style={{ color: 'var(--text)' }}>
      <input
        type="radio"
        name="cta-action"
        checked={action === a}
        disabled={disabled}
        onChange={() => setDraft((d) => ({ ...d, action: a }))}
        style={{ accentColor: 'var(--primary)' }}
      />
      {label}
    </label>
  )
  const swatchRow = (label: string, key: 'color' | 'background') => (
    <div className="flex items-center gap-1.5">
      <span className="text-[11px] font-semibold w-16" style={{ color: 'var(--text-muted)' }}>{label}</span>
      {CTA_COLORS.map((c) => {
        const on = (draft[key] ?? '').toLowerCase() === c.toLowerCase()
        return (
          <button
            key={c}
            onClick={() => setDraft((d) => ({ ...d, [key]: on ? undefined : c }))}
            className="w-5 h-5 rounded-full"
            style={{ background: c, border: on ? '2px solid var(--text)' : '2px solid var(--border)' }}
            aria-label={`${label} ${c}`}
            aria-pressed={on}
          />
        )
      })}
    </div>
  )

  return (
    <div
      className={`w-64 rounded-xl p-3 flex flex-col gap-3 text-left ${className ?? ''}`}
      style={{ background: 'var(--panel)', border: '1px solid var(--panel-border)', boxShadow: 'var(--sh-md)', cursor: 'default' }}
      onMouseDown={stop}
      onClick={stop}
    >
      <div className="flex items-center justify-between">
        <span className="text-[12px] font-bold uppercase tracking-wide" style={{ color: 'var(--text)' }}>{t('studio.buttonOptions')}</span>
        <button onClick={onClose} aria-label={t('studio.cancel')} className="w-6 h-6 grid place-items-center rounded-md" style={{ color: 'var(--text-muted)' }}>
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round"><path d="M18 6 6 18M6 6l12 12" /></svg>
        </button>
      </div>

      <label className="flex flex-col gap-1">
        <span className="text-[11px] font-semibold" style={{ color: 'var(--text-muted)' }}>{t('studio.buttonText')}</span>
        <input
          className="w-full px-2.5 py-1.5 rounded-md text-[13px]"
          style={{ background: 'var(--input-bg)', color: 'var(--text)', border: '1px solid var(--border)' }}
          value={draft.label ?? ''}
          placeholder={defaultLabel}
          onChange={(e) => setDraft((d) => ({ ...d, label: e.target.value }))}
        />
      </label>

      <div className="flex flex-col gap-1.5">
        <span className="text-[11px] font-semibold" style={{ color: 'var(--text-muted)' }}>{t('studio.buttonGoTo')}</span>
        {stepIsClip && radio('continue', t('studio.ctaContinue'))}
        {radio('next', t('studio.ctaNextStep'))}
        {radio('chapter', t('studio.ctaChapter'), sections.length === 0)}
        {action === 'chapter' && sections.length > 0 && (
          <select
            className="w-full px-2.5 py-1.5 rounded-md text-[13px]"
            style={{ background: 'var(--input-bg)', color: 'var(--text)', border: '1px solid var(--border)' }}
            value={draft.sectionId ?? ''}
            onChange={(e) => setDraft((d) => ({ ...d, sectionId: e.target.value || undefined }))}
          >
            <option value="">{t('studio.ctaChapterPick')}</option>
            {sections.map((s) => (
              <option key={s.id} value={s.id}>{s.name}</option>
            ))}
          </select>
        )}
        {sections.length === 0 && (
          <span className="text-[11px]" style={{ color: 'var(--text-dim)' }}>{t('studio.ctaNoChapters')}</span>
        )}
        {radio('url', t('studio.ctaOpenUrl'))}
        {action === 'url' && (
          <>
            <input
              className="w-full px-2.5 py-1.5 rounded-md text-[13px] mono"
              style={{ background: 'var(--input-bg)', color: 'var(--text)', border: '1px solid var(--border)' }}
              value={draft.url ?? ''}
              placeholder={t('studio.ctaUrlPlaceholder')}
              onChange={(e) => setDraft((d) => ({ ...d, url: e.target.value }))}
            />
            <span className="text-[11px]" style={{ color: 'var(--text-dim)' }}>{t('studio.ctaOpensNewTab')}</span>
          </>
        )}
      </div>

      <div className="flex flex-col gap-1.5">
        <span className="text-[11px] font-semibold" style={{ color: 'var(--text-muted)' }}>{t('studio.buttonStyle')}</span>
        <div className="flex items-center gap-2">
          <span className="text-[11px] font-semibold w-16" style={{ color: 'var(--text-muted)' }}>{t('studio.fontSize')}</span>
          <div className="flex items-center gap-1 rounded-md" style={{ border: '1px solid var(--border)' }}>
            <button
              onClick={() => setDraft((d) => ({ ...d, size: Math.max(12, (d.size ?? 14) - 1) }))}
              className="w-6 h-6 grid place-items-center text-[13px]"
              style={{ color: 'var(--text)' }}
              aria-label="−"
            >−</button>
            <span className="text-[12px] font-semibold tabular-nums w-5 text-center" style={{ color: 'var(--text)' }}>{draft.size ?? 14}</span>
            <button
              onClick={() => setDraft((d) => ({ ...d, size: Math.min(20, (d.size ?? 14) + 1) }))}
              className="w-6 h-6 grid place-items-center text-[13px]"
              style={{ color: 'var(--text)' }}
              aria-label="+"
            >+</button>
          </div>
          <button
            onClick={() => setDraft((d) => ({ ...d, bold: !(d.bold ?? true) }))}
            className="w-6 h-6 grid place-items-center rounded-md font-bold text-[13px]"
            style={{
              border: '1px solid var(--border)',
              background: (draft.bold ?? true) ? 'var(--primary-soft)' : 'transparent',
              color: (draft.bold ?? true) ? 'var(--primary-ink)' : 'var(--text-muted)',
            }}
            aria-pressed={draft.bold ?? true}
            aria-label={t('studio.bold')}
          >B</button>
        </div>
        {swatchRow(t('studio.textColor'), 'color')}
        {swatchRow(t('studio.background'), 'background')}
      </div>

      <div className="flex items-center justify-end gap-2 pt-1" style={{ borderTop: '1px solid var(--border)' }}>
        <button onClick={onClose} className="px-3 py-1.5 rounded-md text-[12.5px] font-semibold" style={{ color: 'var(--text-muted)' }}>
          {t('studio.cancel')}
        </button>
        <button onClick={apply} className="px-3.5 py-1.5 rounded-md text-[12.5px] font-semibold text-white" style={{ background: 'var(--primary)' }}>
          ✓ {t('studio.apply')}
        </button>
      </div>
    </div>
  )
}
