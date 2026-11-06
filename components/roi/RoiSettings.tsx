'use client'

import { useState, type CSSProperties } from 'react'
import { useTranslation } from 'react-i18next'
import { supabase } from '@/lib/supabase'
import { useOrg } from '@/lib/org-context'
import { saveRoiConfig } from '@/lib/org-service'
import {
  type RoiConfig,
  type RoiCurrency,
  normalizeRoiConfig,
} from '@/lib/roi-config'

const CURRENCIES: RoiCurrency[] = ['$', '€', '£', '¥']

export default function RoiSettings({
  initial,
  onSaved,
}: {
  initial: RoiConfig
  onSaved?: () => void
}) {
  const { t } = useTranslation()
  const { refreshProfile } = useOrg()
  const [draft, setDraft] = useState<RoiConfig>(initial)
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const set = (patch: Partial<RoiConfig>) => setDraft((d) => ({ ...d, ...patch }))

  const setSegment = (index: number, patch: Partial<RoiConfig['segments'][number]>) => {
    setDraft((d) => {
      const segments = d.segments.map((s, i) => (i === index ? { ...s, ...patch } : s))
      return { ...d, segments: segments as RoiConfig['segments'] }
    })
  }

  const setGrowth = (index: number, value: number) => {
    setDraft((d) => {
      const growthRates = [...d.growthRates] as RoiConfig['growthRates']
      growthRates[index] = value
      return { ...d, growthRates }
    })
  }

  const save = async () => {
    if (!supabase) {
      setError(t('roi.offline'))
      return
    }
    setSaving(true)
    setError(null)
    setMessage(null)
    try {
      const next = normalizeRoiConfig(draft)
      await saveRoiConfig(supabase, next)
      setDraft(next)
      refreshProfile()
      onSaved?.()
      setMessage(t('roi.saved'))
    } catch (err) {
      setError(err instanceof Error ? err.message : t('roi.saveFailed'))
    } finally {
      setSaving(false)
    }
  }

  const field: CSSProperties = {
    display: 'flex', flexDirection: 'column', gap: 6, fontSize: 13, fontWeight: 650, color: 'var(--text)',
  }
  const input: CSSProperties = {
    font: 'inherit', fontWeight: 500, fontSize: 14, padding: '8px 10px', borderRadius: 8,
    border: '1px solid var(--border)', background: 'var(--input-bg)', color: 'var(--text)',
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 22, maxWidth: 760 }}>
      <div>
        <h2 style={{ margin: 0, fontSize: 18, fontWeight: 800 }}>{t('roi.settingsTitle')}</h2>
        <p style={{ margin: '6px 0 0', color: 'var(--text-dim)', fontSize: 14, lineHeight: 1.55 }}>
          {t('roi.settingsIntro')}
        </p>
      </div>

      <label style={field}>
        {t('roi.fieldTitle')}
        <input style={input} value={draft.title} maxLength={80} onChange={(e) => set({ title: e.target.value })} />
      </label>
      <label style={field}>
        {t('roi.fieldIntro')}
        <textarea style={{ ...input, minHeight: 72, resize: 'vertical' }} value={draft.intro} maxLength={400} onChange={(e) => set({ intro: e.target.value })} />
      </label>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 14 }}>
        <label style={field}>
          {t('roi.fieldProduct')}
          <input style={input} value={draft.productName} maxLength={80} onChange={(e) => set({ productName: e.target.value })} />
        </label>
        <label style={field}>
          {t('roi.fieldAmountLabel')}
          <input style={input} value={draft.amountLabel} maxLength={60} onChange={(e) => set({ amountLabel: e.target.value })} />
        </label>
        <label style={field}>
          {t('roi.fieldCurrency')}
          <select style={input} value={draft.currency} onChange={(e) => set({ currency: e.target.value as RoiCurrency })}>
            {CURRENCIES.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </label>
      </div>

      <div>
        <h3 style={{ margin: '0 0 10px', fontSize: 14, fontWeight: 800 }}>{t('roi.segmentsHeading')}</h3>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ display: 'grid', gridTemplateColumns: '1.4fr repeat(3, 1fr)', gap: 8, fontSize: 11, color: 'var(--text-dim)', fontWeight: 700 }}>
            <span>{t('roi.segmentLabel')}</span>
            <span>{t('roi.segmentAmount')}</span>
            <span>{t('roi.segmentMin')}</span>
            <span>{t('roi.segmentMax')}</span>
          </div>
          {draft.segments.map((seg, i) => (
            <div key={seg.id} style={{ display: 'grid', gridTemplateColumns: '1.4fr repeat(3, 1fr)', gap: 8 }}>
              <input style={input} aria-label={t('roi.segmentLabel')} value={seg.label} maxLength={40} onChange={(e) => setSegment(i, { label: e.target.value })} />
              <input style={input} aria-label={t('roi.segmentAmount')} type="number" value={seg.amount} onChange={(e) => setSegment(i, { amount: Number(e.target.value) })} />
              <input style={input} aria-label={t('roi.segmentMin')} type="number" value={seg.min} onChange={(e) => setSegment(i, { min: Number(e.target.value) })} />
              <input style={input} aria-label={t('roi.segmentMax')} type="number" value={seg.max} onChange={(e) => setSegment(i, { max: Number(e.target.value) })} />
            </div>
          ))}
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: 14 }}>
        <label style={field}>
          {t('roi.fieldAddressable')}
          <input style={input} type="number" min={0} max={100} value={draft.addressablePct} onChange={(e) => set({ addressablePct: Number(e.target.value) })} />
        </label>
        <label style={field}>
          {t('roi.fieldSavings')}
          <input style={input} type="number" min={0} max={95} value={draft.savingsPct} onChange={(e) => set({ savingsPct: Number(e.target.value) })} />
        </label>
        {draft.growthRates.map((g, i) => (
          <label key={i} style={field}>
            {t('roi.fieldGrowth', { n: i + 1 })}
            <input style={input} type="number" min={0} max={100} value={g} onChange={(e) => setGrowth(i, Number(e.target.value))} />
          </label>
        ))}
      </div>

      <label style={field}>
        {t('roi.fieldDisclaimer')}
        <textarea style={{ ...input, minHeight: 64, resize: 'vertical' }} value={draft.disclaimer} maxLength={400} onChange={(e) => set({ disclaimer: e.target.value })} />
      </label>

      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        <button type="button" className="btn btn-primary" onClick={save} disabled={saving}>
          {saving ? t('roi.saving') : t('roi.save')}
        </button>
        {message && <span style={{ color: 'var(--primary-ink)', fontSize: 13, fontWeight: 650 }}>{message}</span>}
        {error && <span style={{ color: '#b42318', fontSize: 13 }}>{error}</span>}
      </div>
    </div>
  )
}
