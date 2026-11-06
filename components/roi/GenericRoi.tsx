'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { useTranslation } from 'react-i18next'
import { jsPDF } from 'jspdf'
import { supabase } from '@/lib/supabase'
import { useOrg } from '@/lib/org-context'
import { registerPdfFont } from '@/lib/pdf-fonts'
import {
  type RoiScenario,
  applyRoiLocaleDefaults,
  computeRoi,
  configIsEmpty,
  formatMoney,
  normalizeRoiConfig,
} from '@/lib/roi-config'

export default function GenericRoi({
  shareToken = null,
  onLeadCaptured,
}: {
  shareToken?: string | null
  onLeadCaptured?: (email: string) => void
}) {
  const { t, i18n } = useTranslation()
  const { organization, canManageOrg } = useOrg()
  const [shareRaw, setShareRaw] = useState<unknown>(undefined)
  const [step, setStep] = useState(0)
  const [segIndex, setSegIndex] = useState(1)
  const [amount, setAmount] = useState<number | null>(null)
  const [addressable, setAddressable] = useState<number | null>(null)
  const [savings, setSavings] = useState<number | null>(null)
  const [scenario, setScenario] = useState<RoiScenario>('base')
  const [growthIndex, setGrowthIndex] = useState(1)
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [company, setCompany] = useState('')
  const [sendState, setSendState] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle')

  useEffect(() => {
    if (!shareToken || !supabase) return
    let cancelled = false
    supabase.rpc('roi_config_for_share', { token: shareToken }).then(({ data }) => {
      if (!cancelled) setShareRaw(data ?? {})
    })
    return () => { cancelled = true }
  }, [shareToken])

  const raw = shareToken ? shareRaw : organization?.roi_config
  const empty = configIsEmpty(raw)
  const config = useMemo(() => {
    const base = normalizeRoiConfig(raw)
    if (!empty) return base
    return applyRoiLocaleDefaults(base, {
      title: t('roi.defaultTitle'),
      intro: t('roi.defaultIntro'),
      productName: t('roi.defaultProduct'),
      amountLabel: t('roi.defaultAmount'),
      disclaimer: t('roi.defaultDisclaimer'),
      segments: [t('roi.defaultSegment0'), t('roi.defaultSegment1'), t('roi.defaultSegment2')],
    })
  }, [raw, empty, t, i18n.language])

  const segment = config.segments[segIndex]
  const spend = amount ?? segment.amount
  const addressablePct = addressable ?? config.addressablePct
  const savingsPct = savings ?? config.savingsPct
  const growth = config.growthRates[growthIndex]
  const result = computeRoi({ amount: spend, addressablePct, savingsPct, scenario, growthRate: growth })
  const money = (n: number) => formatMoney(n, config.currency)

  const pickSegment = (i: number) => {
    setSegIndex(i)
    setAmount(config.segments[i].amount)
  }

  const downloadPdf = async () => {
    const doc = new jsPDF({ unit: 'pt', format: 'a4' })
    const font = await registerPdfFont(doc, i18n.language)
    const ink = '#14213D'
    const accent = '#FA7A05'
    doc.setFillColor(20, 33, 61)
    doc.rect(0, 0, 595, 92, 'F')
    doc.setFont(font, 'bold')
    doc.setTextColor(250, 122, 5)
    doc.setFontSize(16)
    doc.text('DemoStacker', 40, 40)
    doc.setTextColor(255, 255, 255)
    doc.setFontSize(20)
    doc.text(config.title, 40, 68)

    doc.setTextColor(ink)
    doc.setFontSize(12)
    doc.setFont(font, 'normal')
    const who = company.trim() || name.trim()
    doc.text(who ? `${config.productName} · ${who}` : config.productName, 40, 130)
    doc.setFontSize(11)
    doc.setTextColor(90, 98, 112)
    doc.text(`${config.amountLabel}: ${money(spend)} · ${segment.label}`, 40, 150)

    doc.setFont(font, 'bold')
    doc.setTextColor(accent)
    doc.setFontSize(13)
    doc.text(t('roi.yr1'), 40, 196)
    doc.setFontSize(32)
    doc.text(money(result.yr1), 40, 232)

    doc.setFontSize(12)
    doc.setTextColor(ink)
    const cols = [
      [t('roi.yr2'), money(result.yr2)],
      [t('roi.yr3'), money(result.yr3)],
      [t('roi.total'), money(result.total)],
    ]
    cols.forEach(([label, value], i) => {
      const x = 40 + i * 170
      doc.setFont(font, 'normal')
      doc.setFontSize(10)
      doc.setTextColor(90, 98, 112)
      doc.text(label, x, 280)
      doc.setFont(font, 'bold')
      doc.setFontSize(16)
      doc.setTextColor(ink)
      doc.text(value, x, 302)
    })

    doc.setFont(font, 'normal')
    doc.setFontSize(11)
    doc.setTextColor(50, 56, 68)
    const lines = doc.splitTextToSize(
      t('roi.pdfAssumptions', {
        addressable: Math.round(addressablePct),
        savings: result.ratePct.toFixed(0),
        growth,
        product: config.productName,
      }),
      500,
    )
    doc.text(lines, 40, 350)
    doc.setFontSize(9)
    doc.setTextColor(120, 126, 138)
    const fine = doc.splitTextToSize(config.disclaimer, 500)
    doc.text(fine, 40, 430)
    doc.text('demostacker.com', 40, 800)

    const slug = (company || 'report').replace(/[^\w.-]+/g, '_').slice(0, 40)
    doc.save(`ROI_${slug}.pdf`)
  }

  const send = async () => {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setSendState('error')
      return
    }
    setSendState('sending')
    try {
      const doc = new jsPDF({ unit: 'pt', format: 'a4' })
      const font = await registerPdfFont(doc, i18n.language)
      doc.setFont(font, 'normal')
      doc.setFontSize(16)
      doc.text(config.title, 40, 60)
      doc.setFontSize(28)
      doc.text(money(result.yr1), 40, 110)
      doc.setFontSize(11)
      doc.text(`${t('roi.total')} ${money(result.total)}`, 40, 140)
      const fine = doc.splitTextToSize(config.disclaimer, 500)
      doc.setFontSize(9)
      doc.text(fine, 40, 180)
      const pdfBase64 = doc.output('datauristring').split(',')[1]
      if (!supabase) throw new Error('offline')
      const { error } = await supabase.functions.invoke('send-roi-report', {
        body: {
          shareToken: shareToken || undefined,
          pdfBase64,
          pdfFilename: `ROI_${(company || 'report').replace(/[^\w.-]+/g, '_').slice(0, 40)}.pdf`,
          lead: {
            name: name.trim(),
            email: email.trim(),
            company: company.trim() || name.trim(),
            size: segment.id,
            sizeLabel: segment.label,
            platforms: [],
            platformLabel: config.amountLabel,
            savings: result.yr1,
            spend,
            pctBill: result.pctOfAmount,
            consumptionPct: addressablePct,
            deflectionPct: Math.round(result.ratePct),
            aiPct: 0,
            biPct: 0,
            sensitivityMode: scenario,
            growthRate: growth,
            yr1: result.yr1,
            yr2: result.yr2,
            yr3: result.yr3,
            total3yr: result.total,
            currency: config.currency,
            productName: config.productName,
            disclaimer: config.disclaimer,
          },
        },
      })
      if (error) throw error
      onLeadCaptured?.(email.trim())
      setSendState('sent')
    } catch {
      setSendState('error')
    }
  }

  const card: React.CSSProperties = {
    background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 14, padding: 18,
  }
  const input: React.CSSProperties = {
    font: 'inherit', fontSize: 14, padding: '8px 10px', borderRadius: 8, width: '100%',
    border: '1px solid var(--border)', background: 'var(--input-bg)', color: 'var(--text)',
  }

  return (
    <div style={{ maxWidth: 880, margin: '0 auto', padding: '28px 20px 80px', color: 'var(--text)' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 16, alignItems: 'flex-start', flexWrap: 'wrap' }}>
        <div>
          <h1 style={{ margin: 0, fontSize: 28, fontWeight: 800, letterSpacing: '-0.03em' }}>{config.title}</h1>
          <p style={{ margin: '8px 0 0', maxWidth: 560, color: 'var(--text-dim)', lineHeight: 1.55 }}>{config.intro}</p>
        </div>
        {canManageOrg && !shareToken && (
          <Link href="/org-admin?tab=roi" className="btn btn-ghost" style={{ textDecoration: 'none' }}>
            {t('roi.configure')}
          </Link>
        )}
      </div>

      <div style={{ display: 'flex', gap: 8, margin: '22px 0' }}>
        {[t('roi.stepProfile'), t('roi.stepAssumptions'), t('roi.stepResults')].map((label, i) => (
          <button
            key={label}
            type="button"
            onClick={() => setStep(i)}
            style={{
              border: 0, borderRadius: 999, padding: '6px 12px', cursor: 'pointer', fontWeight: 700, fontSize: 13,
              background: step === i ? 'var(--primary)' : 'var(--surface)',
              color: step === i ? '#fff' : 'var(--text-dim)',
            }}
          >
            {i + 1}. {label}
          </button>
        ))}
      </div>

      {step === 0 && (
        <div style={card}>
          <p style={{ margin: '0 0 12px', fontWeight: 750 }}>{t('roi.pickSegment')}</p>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: 10 }}>
            {config.segments.map((s, i) => (
              <button
                key={s.id}
                type="button"
                onClick={() => pickSegment(i)}
                style={{
                  textAlign: 'left', borderRadius: 12, padding: 14, cursor: 'pointer',
                  border: segIndex === i ? '2px solid var(--primary)' : '1px solid var(--border)',
                  background: segIndex === i ? 'var(--primary-soft)' : 'transparent',
                  color: 'var(--text)',
                }}
              >
                <b>{s.label}</b>
                <div style={{ color: 'var(--text-dim)', marginTop: 4, fontSize: 13 }}>{money(s.amount)}</div>
              </button>
            ))}
          </div>
          <label style={{ display: 'block', marginTop: 18, fontWeight: 700, fontSize: 14 }}>
            {config.amountLabel}
            <div style={{ fontSize: 22, fontWeight: 800, margin: '6px 0' }}>{money(spend)}</div>
            <input
              className="calc-range"
              type="range"
              min={segment.min}
              max={segment.max}
              step={segment.step}
              value={Math.min(segment.max, Math.max(segment.min, spend))}
              onChange={(e) => setAmount(Number(e.target.value))}
              style={{ width: '100%' }}
            />
          </label>
          <div style={{ marginTop: 16, display: 'flex', justifyContent: 'flex-end' }}>
            <button type="button" className="btn btn-primary" onClick={() => setStep(1)}>{t('roi.next')}</button>
          </div>
        </div>
      )}

      {step === 1 && (
        <div style={{ ...card, display: 'flex', flexDirection: 'column', gap: 16 }}>
          <Slider
            label={t('roi.addressable')}
            hint={t('roi.addressableHint')}
            value={addressablePct}
            min={0}
            max={100}
            suffix="%"
            onChange={setAddressable}
          />
          <Slider
            label={t('roi.savings')}
            hint={t('roi.savingsHint', { product: config.productName })}
            value={savingsPct}
            min={0}
            max={95}
            suffix="%"
            onChange={setSavings}
          />
          <div>
            <div style={{ fontWeight: 700, marginBottom: 8 }}>{t('roi.growth')}</div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {config.growthRates.map((g, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => setGrowthIndex(i)}
                  className={growthIndex === i ? 'btn btn-primary' : 'btn btn-ghost'}
                >
                  {g}%
                </button>
              ))}
            </div>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            <button type="button" className="btn btn-ghost" onClick={() => setStep(0)}>{t('roi.back')}</button>
            <button type="button" className="btn btn-primary" onClick={() => setStep(2)}>{t('roi.next')}</button>
          </div>
        </div>
      )}

      {step === 2 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div style={{ ...card, background: 'var(--primary-soft)', borderColor: 'transparent' }}>
            <div style={{ fontSize: 12, fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase', color: 'var(--primary-ink)' }}>
              {t('roi.yr1')}
            </div>
            <div style={{ fontSize: 40, fontWeight: 850, letterSpacing: '-0.03em', color: 'var(--primary-ink)' }}>{money(result.yr1)}</div>
            <p style={{ margin: '6px 0 0', color: 'var(--text)' }}>
              {t('roi.resultLine', {
                product: config.productName,
                pct: result.pctOfAmount.toFixed(1),
                amount: config.amountLabel.toLowerCase(),
              })}
            </p>
            <div style={{ display: 'flex', gap: 8, marginTop: 12, flexWrap: 'wrap' }}>
              {(['conservative', 'base', 'aggressive'] as RoiScenario[]).map((s) => (
                <button key={s} type="button" onClick={() => setScenario(s)} className={scenario === s ? 'btn btn-primary' : 'btn btn-ghost'}>
                  {t(`roi.scenario_${s}`)}
                </button>
              ))}
            </div>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: 10 }}>
            {[
              [t('roi.yr2'), result.yr2],
              [t('roi.yr3'), result.yr3],
              [t('roi.total'), result.total],
            ].map(([label, value]) => (
              <div key={String(label)} style={card}>
                <div style={{ fontSize: 12, color: 'var(--text-dim)', fontWeight: 700 }}>{label}</div>
                <div style={{ fontSize: 22, fontWeight: 800, marginTop: 4 }}>{money(Number(value))}</div>
              </div>
            ))}
          </div>
          <div style={card}>
            <h2 style={{ margin: '0 0 12px', fontSize: 16 }}>{t('roi.contactTitle')}</h2>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 10 }}>
              <input style={input} placeholder={t('roi.name')} value={name} onChange={(e) => setName(e.target.value)} />
              <input style={input} placeholder={t('roi.email')} type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
              <input style={input} placeholder={t('roi.company')} value={company} onChange={(e) => setCompany(e.target.value)} />
            </div>
            <div style={{ display: 'flex', gap: 8, marginTop: 12, flexWrap: 'wrap', alignItems: 'center' }}>
              <button type="button" className="btn btn-primary" onClick={send} disabled={sendState === 'sending'}>
                {sendState === 'sending' ? t('roi.sending') : t('roi.send')}
              </button>
              <button type="button" className="btn btn-ghost" onClick={downloadPdf}>{t('roi.download')}</button>
              {sendState === 'sent' && <span style={{ color: 'var(--primary-ink)', fontWeight: 700 }}>{t('roi.sent')}</span>}
              {sendState === 'error' && <span style={{ color: '#b42318' }}>{t('roi.sendFailed')}</span>}
            </div>
          </div>
          <p style={{ margin: 0, fontSize: 12, color: 'var(--text-dim)', lineHeight: 1.5 }}>{config.disclaimer}</p>
          <button type="button" className="btn btn-ghost" style={{ alignSelf: 'flex-start' }} onClick={() => setStep(1)}>{t('roi.back')}</button>
        </div>
      )}
    </div>
  )
}

function Slider({
  label, hint, value, min, max, suffix, onChange,
}: {
  label: string
  hint: string
  value: number
  min: number
  max: number
  suffix: string
  onChange: (n: number) => void
}) {
  return (
    <label style={{ display: 'block' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 700 }}>
        <span>{label}</span>
        <span>{Math.round(value)}{suffix}</span>
      </div>
      <div style={{ color: 'var(--text-dim)', fontSize: 13, fontWeight: 500, margin: '2px 0 6px' }}>{hint}</div>
      <input className="calc-range" type="range" min={min} max={max} value={value} onChange={(e) => onChange(Number(e.target.value))} style={{ width: '100%' }} />
    </label>
  )
}
