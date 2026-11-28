'use client'

import { useReducer, useState, useEffect, useCallback } from 'react'
import { useTranslation } from 'react-i18next'
import { supabase } from '@/lib/supabase'
import { registerPdfFont } from '@/lib/pdf-fonts'
import {
  SEGMENTS, PLATFORM_LABELS, SENSITIVITY, GROWTH_RATES,
  type SegmentKey, type ScenarioKey,
  calculateROI, getDefaultSpend, getPlatformInsight, getAIVariabilityNote,
  fmt$, fmtQ, loadLeads, saveLeads, type Lead, type CalcInputs,
} from '@/lib/calculator-engine'

// ─── State ────────────────────────────────────────────────────────────────────

interface WizardState {
  step: 1 | 2 | 3
  size: SegmentKey
  platforms: string[]
  spend: number
  aiPct: number
  consumptionPct: number
  deflectionPct: number
  scenario: ScenarioKey
  growthRate: number
  // contact (used in step 3)
  firstName: string
  email: string
  company: string
}

type Action =
  | { type: 'SET_SIZE'; size: SegmentKey }
  | { type: 'TOGGLE_PLATFORM'; platform: string }
  | { type: 'SET_SPEND'; spend: number }
  | { type: 'SET_AI_PCT'; aiPct: number }
  | { type: 'SET_CONSUMPTION_PCT'; pct: number }
  | { type: 'SET_DEFLECTION_PCT'; pct: number }
  | { type: 'SET_SCENARIO'; scenario: ScenarioKey }
  | { type: 'SET_GROWTH'; rate: number }
  | { type: 'SET_CONTACT'; field: 'firstName' | 'email' | 'company'; value: string }
  | { type: 'GO_TO_STEP'; step: 1 | 2 | 3 }

function initialState(): WizardState {
  const seg = SEGMENTS.medium
  return {
    step: 1,
    size: 'medium',
    platforms: ['snowflake'],
    spend: seg.spendMid,
    aiPct: 30,
    consumptionPct: seg.consumptionPct,
    deflectionPct: seg.deflectionPct,
    scenario: 'base',
    growthRate: 25,
    firstName: '',
    email: '',
    company: '',
  }
}

function reducer(state: WizardState, action: Action): WizardState {
  switch (action.type) {
    case 'SET_SIZE': {
      const seg = SEGMENTS[action.size]
      const spend = getDefaultSpend(action.size, state.platforms)
      return { ...state, size: action.size, consumptionPct: seg.consumptionPct, deflectionPct: seg.deflectionPct, spend }
    }
    case 'TOGGLE_PLATFORM': {
      const has = state.platforms.includes(action.platform)
      if (has && state.platforms.length === 1) return state // must keep at least 1
      const platforms = has
        ? state.platforms.filter((p) => p !== action.platform)
        : [...state.platforms, action.platform]
      return { ...state, platforms, spend: getDefaultSpend(state.size, platforms) }
    }
    case 'SET_SPEND': return { ...state, spend: action.spend }
    case 'SET_AI_PCT': return { ...state, aiPct: action.aiPct }
    case 'SET_CONSUMPTION_PCT': return { ...state, consumptionPct: action.pct }
    case 'SET_DEFLECTION_PCT': return { ...state, deflectionPct: action.pct }
    case 'SET_SCENARIO': return { ...state, scenario: action.scenario }
    case 'SET_GROWTH': return { ...state, growthRate: action.rate }
    case 'SET_CONTACT': return { ...state, [action.field]: action.value }
    case 'GO_TO_STEP': return { ...state, step: action.step }
    default: return state
  }
}

// ─── Shared UI primitives ─────────────────────────────────────────────────────

function Card({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  return (
    <div
      className={`rounded-2xl p-5 ${className}`}
      style={{ background: 'var(--surface)', border: '1px solid var(--border)' }}
    >
      {children}
    </div>
  )
}

function CardWithAccent({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  return (
    <div
      className={`rounded-2xl p-5 overflow-hidden ${className}`}
      style={{
        background: 'var(--surface)',
        border: '1px solid var(--border)',
        borderTop: '2px solid var(--brand-accent)',
      }}
    >
      {children}
    </div>
  )
}

function SectionLabel({ children }: { children: React.ReactNode }) {
  return <p className="text-xs font-semibold uppercase tracking-widest mb-3" style={{ color: 'var(--text-dim)' }}>{children}</p>
}

function SliderRow({
  label, value, min, max, step = 1, suffix = '%', onChange, hint,
}: {
  label: string; value: number; min: number; max: number; step?: number; suffix?: string; onChange: (v: number) => void; hint?: string
}) {
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between">
        <span className="text-sm" style={{ color: 'var(--text-muted)' }}>{label}</span>
        <span className="text-sm font-semibold tabular-nums" style={{ color: 'var(--brand-accent)' }}>
          {suffix === '$' ? fmt$(value) : `${value}${suffix}`}
        </span>
      </div>
      <input
        type="range"
        className="calc-range"
        min={min} max={max} step={step} value={value}
        onChange={(e) => onChange(Number(e.target.value))}
      />
      {hint && <p className="text-xs" style={{ color: 'var(--text-dim)' }}>{hint}</p>}
    </div>
  )
}

// ─── Step Indicator ───────────────────────────────────────────────────────────

function StepIndicator({ current }: { current: number }) {
  const { t } = useTranslation()
  const stepLabels = [t('calc.stepProfile'), t('calc.stepWorkload'), t('calc.stepROI')]
  return (
    <div className="flex items-center gap-2 mb-8">
      {stepLabels.map((label, i) => {
        const n = i + 1
        const active = n === current
        const done = n < current
        return (
          <div key={n} className="flex items-center gap-2">
            <div
              className="flex items-center justify-center w-7 h-7 rounded-full text-sm font-bold transition-all"
              style={{
                background: active || done ? 'var(--brand-accent)' : 'var(--surface)',
                border: active || done ? 'none' : '1px solid var(--border)',
                color: active || done ? '#fff' : 'var(--text-dim)',
              }}
            >
              {done ? '✓' : n}
            </div>
            <span
              className="text-sm font-medium hidden sm:inline"
              style={{ color: active ? 'var(--text)' : 'var(--text-dim)' }}
            >
              {label}
            </span>
            {i < stepLabels.length - 1 && (
              <div className="w-8 h-px mx-1" style={{ background: 'var(--border)' }} />
            )}
          </div>
        )
      })}
    </div>
  )
}

// ─── Step 1: Company Profile ──────────────────────────────────────────────────

const PLATFORMS = [
  { key: 'snowflake', label: 'Snowflake' },
  { key: 'databricks', label: 'Databricks' },
  { key: 'bigquery', label: 'BigQuery' },
  { key: 'synapse', label: 'Azure Synapse' },
  { key: 'redshift', label: 'AWS Redshift' },
  { key: 'other', label: 'Other' },
]

const SEGMENT_LABEL_KEYS: Record<SegmentKey, string> = {
  small: 'calc.segStarter',
  medium: 'calc.segGrowth',
  large: 'calc.segEnterprise',
}

const SCENARIO_LABEL_KEYS: Record<ScenarioKey, string> = {
  conservative: 'calc.scenarioConservative',
  base: 'calc.scenarioBase',
  aggressive: 'calc.scenarioAggressive',
}

const SCENARIO_DESC_KEYS: Record<ScenarioKey, string> = {
  conservative: 'calc.scenarioConservativeDesc',
  base: 'calc.scenarioBaseDesc',
  aggressive: 'calc.scenarioAggressiveDesc',
}

function Step1({
  state,
  dispatch,
}: {
  state: WizardState
  dispatch: React.Dispatch<Action>
}) {
  const { t } = useTranslation()
  const seg = SEGMENTS[state.size]
  const platformInsight = getPlatformInsight(state.platforms)

  return (
    <div className="flex flex-col gap-6">
      {/* Size selector */}
      <CardWithAccent>
        <SectionLabel>{t('calc.companySize')}</SectionLabel>
        <div className="grid grid-cols-3 gap-3">
          {(Object.keys(SEGMENTS) as SegmentKey[]).map((key) => {
            const s = SEGMENTS[key]
            const active = state.size === key
            return (
              <button
                key={key}
                onClick={() => dispatch({ type: 'SET_SIZE', size: key })}
                className="flex flex-col items-center gap-1 p-4 rounded-xl text-center transition-all"
                style={{
                  background: active ? 'rgba(250, 122, 5,0.12)' : 'var(--input-bg)',
                  border: active ? '1.5px solid var(--brand-accent)' : '1px solid var(--border)',
                  color: active ? 'var(--brand-accent)' : 'var(--text-muted)',
                }}
              >
                <span className="text-2xl">{s.icon}</span>
                <span className="font-semibold text-sm" style={{ color: active ? 'var(--brand-accent)' : 'var(--text)' }}>{t(SEGMENT_LABEL_KEYS[key])}</span>
                <span className="text-xs" style={{ color: 'var(--text-dim)' }}>{s.spendRange}</span>
              </button>
            )
          })}
        </div>
      </CardWithAccent>

      {/* Platform selector */}
      <CardWithAccent>
        <SectionLabel>{t('calc.cloudPlatforms')}</SectionLabel>
        <div className="grid grid-cols-3 gap-2">
          {PLATFORMS.map(({ key, label }) => {
            const active = state.platforms.includes(key)
            return (
              <button
                key={key}
                onClick={() => dispatch({ type: 'TOGGLE_PLATFORM', platform: key })}
                className="px-3 py-2 rounded-lg text-sm font-medium transition-all"
                style={{
                  background: active ? 'rgba(250, 122, 5,0.12)' : 'var(--input-bg)',
                  border: active ? '1.5px solid var(--brand-accent)' : '1px solid var(--border)',
                  color: active ? 'var(--brand-accent)' : 'var(--text-muted)',
                }}
              >
                {key === 'other' ? t('calc.platformOther') : label}
              </button>
            )
          })}
        </div>
        {state.platforms.length > 1 && (
          <p className="mt-3 text-xs" style={{ color: 'var(--text-dim)' }}>
            ✓ {state.platforms.map((p) => (p === 'other' ? t('calc.platformOther') : PLATFORM_LABELS[p])).join(' + ')} — {state.platforms.length >= 3 ? t('calc.platformMultiSpend22') : t('calc.platformMultiSpend16')}
          </p>
        )}
        {platformInsight && (
          <div
            className="mt-3 p-3 rounded-lg text-xs leading-relaxed"
            style={{ background: 'rgba(250, 122, 5,0.08)', border: '1px solid rgba(250, 122, 5,0.25)', color: 'var(--text-muted)' }}
            dangerouslySetInnerHTML={{ __html: t(platformInsight) }}
          />
        )}
      </CardWithAccent>

      {/* Spend slider */}
      <CardWithAccent>
        <SectionLabel>{t('calc.annualCloudSpend')}</SectionLabel>
        <SliderRow
          label={t('calc.totalAnnualSpend')}
          value={state.spend}
          min={seg.spendMin}
          max={seg.spendMax}
          step={seg.spendStep}
          suffix="$"
          onChange={(v) => dispatch({ type: 'SET_SPEND', spend: v })}
          hint={`${t('calc.spendRange')} ${fmt$(seg.spendMin)} – ${fmt$(seg.spendMax)}`}
        />
      </CardWithAccent>

      <button
        onClick={() => dispatch({ type: 'GO_TO_STEP', step: 2 })}
        className="w-full py-3 rounded-xl font-semibold text-white transition-all hover:opacity-90"
        style={{ background: 'var(--brand-accent)' }}
      >
        {t('calc.nextWorkload')}
      </button>
    </div>
  )
}

// ─── Step 2: Workload Details ─────────────────────────────────────────────────

function Step2({
  state,
  dispatch,
}: {
  state: WizardState
  dispatch: React.Dispatch<Action>
}) {
  const { t } = useTranslation()
  return (
    <div className="flex flex-col gap-6">
      {/* Workload mix */}
      <CardWithAccent>
        <SectionLabel>{t('calc.workloadMix')}</SectionLabel>
        <SliderRow
          label={t('calc.aiWorkloadPct')}
          value={state.aiPct}
          min={0} max={100}
          suffix="%"
          onChange={(v) => dispatch({ type: 'SET_AI_PCT', aiPct: v })}
          hint={`${100 - state.aiPct}% ${t('calc.biDashboards')} + ${state.aiPct}% ${t('calc.aiAgents')}`}
        />
        {state.aiPct >= 20 && (
          <div
            className="mt-3 p-3 rounded-lg text-xs leading-relaxed"
            style={{ background: 'rgba(250, 122, 5,0.08)', border: '1px solid rgba(250, 122, 5,0.25)', color: 'var(--text-muted)' }}
          >
            {state.aiPct >= 50
              ? t('calc.aiHighMixBonus', { pct: state.aiPct, bonus: Math.round(state.aiPct / 100 * 15) })
              : t('calc.aiLowMixBonus', { bonus: Math.round(state.aiPct / 100 * 15) })}
          </div>
        )}
      </CardWithAccent>

      {/* Advanced: consumption + deflection */}
      <CardWithAccent>
        <SectionLabel>{t('calc.advancedSettings')}</SectionLabel>
        <div className="flex flex-col gap-5">
          <SliderRow
            label={t('calc.dataAccessPct')}
            value={state.consumptionPct}
            min={10} max={70}
            suffix="%"
            onChange={(v) => dispatch({ type: 'SET_CONSUMPTION_PCT', pct: v })}
            hint={t('calc.dataAccessHint')}
          />
          <SliderRow
            label={t('calc.deflectionRateLabel')}
            value={state.deflectionPct}
            min={10} max={95}
            suffix="%"
            onChange={(v) => dispatch({ type: 'SET_DEFLECTION_PCT', pct: v })}
            hint={t('calc.deflectionHint')}
          />
        </div>
      </CardWithAccent>

      {/* Scenario + growth */}
      <CardWithAccent>
        <SectionLabel>{t('calc.scenarioGrowth')}</SectionLabel>
        <div className="flex flex-col gap-4">
          <div>
            <p className="text-sm mb-2" style={{ color: 'var(--text-muted)' }}>{t('calc.savingsScenario')}</p>
            <div className="flex gap-2">
              {(Object.keys(SENSITIVITY) as ScenarioKey[]).map((key) => (
                <button
                  key={key}
                  onClick={() => dispatch({ type: 'SET_SCENARIO', scenario: key })}
                  className="flex-1 py-2 px-3 rounded-lg text-sm font-medium transition-all"
                  style={{
                    background: state.scenario === key ? 'rgba(250, 122, 5,0.12)' : 'var(--input-bg)',
                    border: state.scenario === key ? '1.5px solid var(--brand-accent)' : '1px solid var(--border)',
                    color: state.scenario === key ? 'var(--brand-accent)' : 'var(--text-muted)',
                  }}
                >
                  {t(SCENARIO_LABEL_KEYS[key])}
                </button>
              ))}
            </div>
            <p className="mt-2 text-xs" style={{ color: 'var(--text-dim)' }}>
              {t(SCENARIO_DESC_KEYS[state.scenario])}
            </p>
          </div>

          <div>
            <p className="text-sm mb-2" style={{ color: 'var(--text-muted)' }}>{t('calc.annualGrowth')}</p>
            <div className="flex gap-2">
              {GROWTH_RATES.map((rate) => (
                <button
                  key={rate}
                  onClick={() => dispatch({ type: 'SET_GROWTH', rate })}
                  className="flex-1 py-2 px-3 rounded-lg text-sm font-medium transition-all"
                  style={{
                    background: state.growthRate === rate ? 'rgba(250, 122, 5,0.12)' : 'var(--input-bg)',
                    border: state.growthRate === rate ? '1.5px solid var(--brand-accent)' : '1px solid var(--border)',
                    color: state.growthRate === rate ? 'var(--brand-accent)' : 'var(--text-muted)',
                  }}
                >
                  {rate}%
                </button>
              ))}
            </div>
          </div>
        </div>
      </CardWithAccent>

      <div className="flex gap-3">
        <button
          onClick={() => dispatch({ type: 'GO_TO_STEP', step: 1 })}
          className="flex-none px-6 py-3 rounded-xl font-semibold transition-all"
          style={{ background: 'var(--surface)', border: '1px solid var(--border)', color: 'var(--text-muted)' }}
        >
          {t('calc.back')}
        </button>
        <button
          onClick={() => dispatch({ type: 'GO_TO_STEP', step: 3 })}
          className="flex-1 py-3 rounded-xl font-semibold text-white transition-all hover:opacity-90"
          style={{ background: 'var(--brand-accent)' }}
        >
          {t('calc.seeResults')}
        </button>
      </div>
    </div>
  )
}

// ─── Step 3: Full Results ─────────────────────────────────────────────────────

function Step3({
  state,
  dispatch,
  leads,
  onSaveLead,
  onOpenPanel,
  onExportPDF,
  toast,
}: {
  state: WizardState
  dispatch: React.Dispatch<Action>
  leads: Lead[]
  onSaveLead: (contact: { firstName: string; email: string; company: string }) => Promise<void>
  onOpenPanel: () => void
  onExportPDF: (contact: { firstName: string; email: string; company: string }) => void
  toast: string
}) {
  const { t } = useTranslation()
  const results = calculateROI({
    size: state.size,
    platforms: state.platforms,
    spend: state.spend,
    aiPct: state.aiPct,
    consumptionPct: state.consumptionPct,
    deflectionPct: state.deflectionPct,
    scenario: state.scenario,
    growthRate: state.growthRate,
  })

  const [firstName, setFirstName] = useState(state.firstName)
  const [email, setEmail] = useState(state.email)
  const [company, setCompany] = useState(state.company)
  const [justSaved, setJustSaved] = useState(false)
  const [isSending, setIsSending] = useState(false)

  const contactOk = firstName.trim() && email.trim() && company.trim()

  const handleSave = async () => {
    if (!contactOk || isSending) return
    setIsSending(true)
    try {
      await onSaveLead({ firstName: firstName.trim(), email: email.trim(), company: company.trim() })
      setJustSaved(true)
      setTimeout(() => {
        setFirstName(''); setEmail(''); setCompany(''); setJustSaved(false)
      }, 1800)
    } finally {
      setIsSending(false)
    }
  }

  const r = state.growthRate / 100
  const biPct = 100 - state.aiPct
  const aiBonus = Math.round(state.aiPct / 100 * 15)
  const aiVariabilityNote = getAIVariabilityNote(state.aiPct)

  const yearRows = [
    { label: t('calc.yr1'), sav: results.yr1, spend: state.spend },
    { label: t('calc.yr2'), sav: results.yr2, spend: state.spend * (1 + r) },
    { label: t('calc.yr3'), sav: results.yr3, spend: state.spend * Math.pow(1 + r, 2) },
  ]

  return (
    <div className="flex flex-col gap-6">
      {/* Scenario pills (live re-calc) */}
      <Card>
        <div className="flex gap-2 mb-2">
          {(Object.keys(SENSITIVITY) as ScenarioKey[]).map((key) => (
            <button
              key={key}
              onClick={() => dispatch({ type: 'SET_SCENARIO', scenario: key })}
              className="flex-1 py-2 px-3 rounded-lg text-sm font-medium transition-all"
              style={{
                background: state.scenario === key ? 'rgba(250, 122, 5,0.12)' : 'var(--input-bg)',
                border: state.scenario === key ? '1.5px solid var(--brand-accent)' : '1px solid var(--border)',
                color: state.scenario === key ? 'var(--brand-accent)' : 'var(--text-muted)',
              }}
            >
              {t(SCENARIO_LABEL_KEYS[key])}
            </button>
          ))}
        </div>
        <p className="text-xs" style={{ color: 'var(--text-dim)' }}>{t(SCENARIO_DESC_KEYS[state.scenario])}</p>
      </Card>

      {/* Savings hero */}
      <div
        className="rounded-2xl p-8 text-center"
        style={{ background: 'linear-gradient(135deg, #FA7A05 0%, #4338CA 100%)' }}
      >
        <div className="flex justify-center gap-3 mb-3">
          <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-white/10 text-white/70">
            {biPct}% BI
          </span>
          <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-white/10 text-white/70">
            {state.aiPct}% AI
          </span>
          {aiBonus > 0 && (
            <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-white/20 text-white">
              {t('calc.aiBoostLabel', { bonus: aiBonus })}
            </span>
          )}
        </div>
        <p className="text-xs font-semibold text-white/60 uppercase tracking-widest mb-2">{t('calc.estYr1Savings')}</p>
        <p className="text-6xl font-bold text-white mb-2">{fmt$(results.yr1)}</p>
        <p className="text-sm text-white/60">
          {state.aiPct >= 50 ? t('calc.perYearAI') : t('calc.perYearBI')}
        </p>
        <p className="text-xs text-white/40 mt-2">
          {t('calc.confidenceRange')} {fmt$(results.confLow)} – {fmt$(results.confHigh)}
        </p>
      </div>

      {/* Metrics grid */}
      <div className="grid grid-cols-2 gap-3">
        {[
          { label: t('calc.billReduction'), value: results.pctBill.toFixed(1) + '%', sub: t('calc.billReductionSub') },
          { label: t('calc.queriesDeflected'), value: fmtQ(results.deflQ), sub: t('calc.queriesDeflectedSub') },
          { label: t('calc.total3yr'), value: fmt$(results.total3yr), sub: t('calc.total3yrSub') },
          { label: t('calc.costPerQueryLabel'), value: '$' + results.cpqBefore.toFixed(2), sub: t('calc.costPerQuerySub') },
        ].map(({ label, value, sub }) => (
          <CardWithAccent key={label}>
            <p className="text-xs font-semibold uppercase tracking-wider mb-1" style={{ color: 'var(--text-dim)' }}>{label}</p>
            <p className="text-2xl font-bold" style={{ color: 'var(--text)' }}>{value}</p>
            <p className="text-xs mt-0.5" style={{ color: 'var(--text-dim)' }}>{sub}</p>
          </CardWithAccent>
        ))}
      </div>

      {/* Before / After */}
      <CardWithAccent>
        <SectionLabel>{t('calc.beforeAfterTitle')}</SectionLabel>
        <div className="grid grid-cols-3 gap-2 text-center mb-3">
          {[
            { label: t('calc.metricCol'), before: t('calc.beforeCol'), after: t('calc.afterCol'), isHeader: true },
            { label: t('calc.consumptionSpend'), before: fmt$(results.consumption), after: fmt$(results.spendAfter) },
            { label: t('calc.liveQueriesYr'), before: fmtQ(results.liveQ), after: fmtQ(results.liveAfterQ) },
            { label: t('calc.costPerQueryRow'), before: '$' + results.cpqBefore.toFixed(2), after: '$' + results.cpqAfter.toFixed(2) },
          ].map(({ label, before, after, isHeader }, i) => (
            <div key={i} className={`contents text-xs ${isHeader ? 'font-semibold' : ''}`}>
              <div className="py-1.5 text-left" style={{ color: isHeader ? 'var(--text-dim)' : 'var(--text-muted)', borderBottom: '1px solid var(--border)' }}>{label}</div>
              <div className="py-1.5 font-medium" style={{ color: isHeader ? 'var(--text-dim)' : 'var(--text)', borderBottom: '1px solid var(--border)' }}>{before}</div>
              <div className="py-1.5 font-semibold" style={{ color: isHeader ? 'var(--text-dim)' : '#4ade80', borderBottom: '1px solid var(--border)' }}>{after}</div>
            </div>
          ))}
        </div>
        {/* Cache bar */}
        <div className="mt-3">
          <div className="flex gap-1 rounded-full overflow-hidden" style={{ height: '20px' }}>
            <div
              className="flex items-center justify-center text-xs text-white font-medium transition-all"
              style={{ width: `${Math.round(results.effectiveDPct * 100)}%`, background: 'var(--brand-accent)' }}
            >
              {Math.round(results.effectiveDPct * 100)}% {t('calc.cached')}
            </div>
            <div
              className="flex items-center justify-center text-xs font-medium transition-all"
              style={{ width: `${Math.round((1 - results.effectiveDPct) * 100)}%`, background: 'var(--border)', color: 'var(--text-dim)' }}
            >
              {Math.round((1 - results.effectiveDPct) * 100)}% {t('calc.live')}
            </div>
          </div>
        </div>
      </CardWithAccent>

      {/* 3-Year projection */}
      <CardWithAccent>
        <SectionLabel>{t('calc.yr3CumulativeTitle', { rate: state.growthRate })}</SectionLabel>
        <div className="flex flex-col gap-3">
          {yearRows.map(({ label, sav, spend: yrSpend }, i) => {
            const pct = results.yr3 > 0 ? Math.round((sav / results.yr3) * 100) : 0
            const barOpacity = [0.5, 0.75, 1][i]
            return (
              <div key={label} className="flex items-center gap-3">
                <span className="text-xs w-12 flex-none" style={{ color: 'var(--text-muted)' }}>{label}</span>
                <div className="flex-1 rounded-full overflow-hidden" style={{ background: 'var(--border)', height: '24px' }}>
                  <div
                    className="h-full rounded-full flex items-center px-2 transition-all duration-500"
                    style={{ width: `${Math.max(pct, 5)}%`, background: `rgba(250, 122, 5,${barOpacity})` }}
                  >
                    <span className="text-xs text-white/70 truncate">{fmt$(yrSpend)} {t('calc.spend')}</span>
                  </div>
                </div>
                <span className="text-sm font-semibold w-16 text-right tabular-nums" style={{ color: 'var(--brand-accent)' }}>{fmt$(sav)}</span>
              </div>
            )
          })}
        </div>
        <div className="mt-4 pt-4 flex justify-between items-center" style={{ borderTop: '1px solid var(--border)' }}>
          <span className="text-sm font-semibold" style={{ color: 'var(--text-muted)' }}>{t('calc.total3yrLabel')}</span>
          <span className="text-2xl font-bold tabular-nums" style={{ color: 'var(--brand-accent)' }}>{fmt$(results.total3yr)}</span>
        </div>
      </CardWithAccent>

      {/* AI Impact panel */}
      <CardWithAccent>
        <SectionLabel>{t('calc.aiImpact')}</SectionLabel>
        <div className="flex gap-2 mb-3">
          <div className="flex-1 rounded-lg overflow-hidden" style={{ height: '8px', background: 'var(--border)' }}>
            <div style={{ width: `${biPct}%`, height: '100%', background: 'rgba(250, 122, 5,0.5)' }} />
          </div>
          <div className="flex-1 rounded-lg overflow-hidden" style={{ height: '8px', background: 'var(--border)' }}>
            <div style={{ width: `${state.aiPct}%`, height: '100%', background: 'var(--brand-accent)' }} />
          </div>
        </div>
        <div className="flex justify-between text-xs mb-3" style={{ color: 'var(--text-dim)' }}>
          <span>{biPct}% {t('calc.biDashboards')}</span>
          <span>{state.aiPct}% {t('calc.aiAgents')}</span>
        </div>
        <div className="grid grid-cols-2 gap-3 mb-3">
          <div className="p-3 rounded-lg" style={{ background: 'var(--input-bg)' }}>
            <p className="text-xs mb-1" style={{ color: 'var(--text-dim)' }}>{t('calc.aiSpendToday')}</p>
            <p className="text-lg font-bold" style={{ color: 'var(--text)' }}>{fmt$(results.aiSpendNow)}</p>
          </div>
          <div className="p-3 rounded-lg" style={{ background: 'var(--input-bg)' }}>
            <p className="text-xs mb-1" style={{ color: 'var(--text-dim)' }}>{t('calc.aiSpendYr3')}</p>
            <p className="text-lg font-bold" style={{ color: 'var(--brand-accent)' }}>{fmt$(results.aiSpendYr3)}</p>
          </div>
        </div>
        <p
          className="text-xs leading-relaxed"
          style={{ color: 'var(--text-muted)' }}
          dangerouslySetInnerHTML={{ __html: t(aiVariabilityNote) }}
        />
      </CardWithAccent>

      {/* Variable → Predictable */}
      <CardWithAccent>
        <SectionLabel>{t('calc.variablePredictable')}</SectionLabel>
        <div className="grid grid-cols-2 gap-4">
          {[
            { period: t('calc.today'), before: results.consumption, after: results.spendAfter },
            { period: t('calc.yr3'), before: results.consumptionYr3, after: results.spendAfterYr3 },
          ].map(({ period, before, after }) => (
            <div key={period}>
              <p className="text-xs font-semibold mb-2" style={{ color: 'var(--text-dim)' }}>{period}</p>
              <div className="flex flex-col gap-1">
                <div className="flex justify-between text-xs">
                  <span style={{ color: 'var(--text-muted)' }}>{t('calc.beforeCol')}</span>
                  <span style={{ color: 'var(--text)' }}>{fmt$(before)}</span>
                </div>
                <div className="flex justify-between text-xs">
                  <span style={{ color: 'var(--text-muted)' }}>{t('calc.afterCol')}</span>
                  <span style={{ color: '#4ade80' }}>{fmt$(after)}</span>
                </div>
              </div>
            </div>
          ))}
        </div>
        <p className="mt-3 text-xs leading-relaxed" style={{ color: 'var(--text-muted)' }}>
          {state.aiPct >= 50
            ? t('calc.predictableHighAI', { pct: state.aiPct })
            : t('calc.predictableLowAI')}
        </p>
      </CardWithAccent>

      {/* Cost of inaction */}
      <CardWithAccent>
        <SectionLabel>{t('calc.costOfInaction')}</SectionLabel>
        <p className="text-xs mb-3" style={{ color: 'var(--text-muted)' }}>
          {state.aiPct >= 50
            ? t('calc.inactionHighAI', { pct: state.aiPct, rate: state.growthRate })
            : t('calc.inactionLowAI')}
        </p>
        <div className="flex gap-3">
          {[
            { label: t('calc.yr1'), value: results.inactionYr1 },
            { label: t('calc.yr2'), value: results.inactionYr2 },
            { label: t('calc.yr3'), value: results.inactionYr3 },
          ].map(({ label, value }) => (
            <div key={label} className="flex-1 p-3 rounded-lg text-center" style={{ background: 'var(--input-bg)' }}>
              <p className="text-xs mb-1" style={{ color: 'var(--text-dim)' }}>{label}</p>
              <p className="text-base font-bold" style={{ color: 'var(--text)' }}>{fmt$(value)}</p>
            </div>
          ))}
        </div>
      </CardWithAccent>

      {/* Lead capture */}
      <CardWithAccent>
        <div className="flex items-center justify-between mb-3">
          <SectionLabel>{t('calc.saveAnalysis')}</SectionLabel>
          {leads.length > 0 && (
            <button
              onClick={onOpenPanel}
              className="text-xs px-3 py-1 rounded-full font-medium transition-all"
              style={{ background: 'rgba(250, 122, 5,0.12)', border: '1px solid rgba(250, 122, 5,0.3)', color: 'var(--brand-accent)' }}
            >
              {t(leads.length === 1 ? 'calc.savedLeadsBtn_one' : 'calc.savedLeadsBtn_other', { count: leads.length })}
            </button>
          )}
        </div>
        <div className="flex flex-col gap-3">
          <div className="grid grid-cols-2 gap-3">
            <input
              type="text"
              placeholder={t('calc.firstNamePlaceholder')}
              value={firstName}
              onChange={(e) => setFirstName(e.target.value)}
              className="px-3 py-2 rounded-lg text-sm outline-none"
              style={{ background: 'var(--input-bg)', border: '1px solid var(--border)', color: 'var(--text)' }}
            />
            <input
              type="email"
              placeholder={t('calc.emailPlaceholder')}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="px-3 py-2 rounded-lg text-sm outline-none"
              style={{ background: 'var(--input-bg)', border: '1px solid var(--border)', color: 'var(--text)' }}
            />
          </div>
          <input
            type="text"
            placeholder={t('calc.companyPlaceholder')}
            value={company}
            onChange={(e) => setCompany(e.target.value)}
            className="px-3 py-2 rounded-lg text-sm outline-none"
            style={{ background: 'var(--input-bg)', border: '1px solid var(--border)', color: 'var(--text)' }}
          />
          <p className="text-xs" style={{ color: 'var(--text-dim)' }}>
            {contactOk ? t('calc.contactReady') : t('calc.contactNeeded')}
          </p>
          <div className="flex gap-3">
            <button
              onClick={handleSave}
              disabled={!contactOk || justSaved || isSending}
              className="flex-1 py-2.5 rounded-xl font-semibold text-sm transition-all"
              style={{
                background: justSaved ? '#22c55e' : contactOk ? 'var(--brand-accent)' : 'var(--surface)',
                color: contactOk || justSaved ? '#fff' : 'var(--text-dim)',
                border: contactOk || justSaved ? 'none' : '1px solid var(--border)',
                opacity: justSaved || isSending ? 0.9 : 1,
              }}
            >
              {isSending ? t('calc.sendingBtn') : justSaved ? t('calc.saveLeadDone') : t('calc.saveLead')}
            </button>
            <button
              onClick={() => onExportPDF({ firstName: firstName.trim() || t('calc.pdfFallbackName'), email: email.trim() || '—', company: company.trim() || t('calc.pdfFallbackCompany') })}
              className="flex-1 py-2.5 rounded-xl font-semibold text-sm transition-all"
              style={{ background: 'var(--surface)', border: '1px solid var(--border)', color: 'var(--text-muted)' }}
            >
              {t('calc.exportPDF')}
            </button>
          </div>
        </div>
      </CardWithAccent>

      {/* Toast */}
      {toast && (
        <div
          className="fixed bottom-6 left-1/2 -translate-x-1/2 px-5 py-3 rounded-xl text-sm font-medium text-white shadow-xl z-50"
          style={{ background: '#1a1a1a', border: '1px solid rgba(250, 122, 5,0.35)' }}
        >
          {toast}
        </div>
      )}

      <button
        onClick={() => dispatch({ type: 'GO_TO_STEP', step: 2 })}
        className="px-6 py-3 rounded-xl font-semibold transition-all self-start"
        style={{ background: 'var(--surface)', border: '1px solid var(--border)', color: 'var(--text-muted)' }}
      >
        {t('calc.adjustSettings')}
      </button>
    </div>
  )
}

// ─── Leads Panel ──────────────────────────────────────────────────────────────

function LeadsPanel({ leads, onClose, onDelete, onExportCSV }: {
  leads: Lead[]
  onClose: () => void
  onDelete: (id: number) => void
  onExportCSV: () => void
}) {
  const { t } = useTranslation()
  return (
    <>
      {/* Overlay */}
      <div
        className="fixed inset-0 z-40 bg-black/50"
        onClick={onClose}
      />
      {/* Panel */}
      <div
        className="fixed top-0 right-0 h-full z-50 flex flex-col overflow-hidden"
        style={{
          width: '380px',
          background: 'var(--hub-sidebar-bg)',
          borderLeft: '1px solid var(--hub-sidebar-border)',
        }}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4" style={{ borderBottom: '1px solid var(--border)' }}>
          <div>
            <p className="font-semibold" style={{ color: 'var(--text)' }}>{t('calc.savedLeadsTitle')}</p>
            <p className="text-xs mt-0.5" style={{ color: 'var(--text-dim)' }}>
              {t(leads.length === 1 ? 'calc.contactsSaved_one' : 'calc.contactsSaved_other', { count: leads.length })}
            </p>
          </div>
          <button onClick={onClose} className="p-2 rounded-lg" style={{ color: 'var(--text-muted)' }}>✕</button>
        </div>
        {/* Actions */}
        {leads.length > 0 && (
          <div className="px-5 py-3 flex gap-2" style={{ borderBottom: '1px solid var(--border)' }}>
            <button
              onClick={onExportCSV}
              className="text-xs px-3 py-1.5 rounded-lg font-medium transition-all"
              style={{ background: 'var(--surface)', border: '1px solid var(--border)', color: 'var(--text-muted)' }}
            >
              {t('calc.exportCSV')}
            </button>
          </div>
        )}
        {/* List */}
        <div className="flex-1 overflow-y-auto px-5 py-4 flex flex-col gap-3">
          {leads.length === 0 ? (
            <div className="text-center py-12">
              <p className="text-3xl mb-3">📋</p>
              <p className="text-sm" style={{ color: 'var(--text-dim)' }}>{t('calc.noLeadsMsg').split('\n').map((line, i) => <span key={i}>{line}{i === 0 && <br />}</span>)}</p>
            </div>
          ) : (
            leads.map((lead) => (
              <div
                key={lead.id}
                className="rounded-xl p-4"
                style={{ background: 'var(--surface)', border: '1px solid var(--border)' }}
              >
                <div className="flex justify-between items-start mb-2">
                  <div>
                    <p className="font-semibold text-sm" style={{ color: 'var(--text)' }}>{lead.name}</p>
                    <p className="text-xs" style={{ color: 'var(--text-muted)' }}>{lead.company}</p>
                    <p className="text-xs" style={{ color: 'var(--text-dim)' }}>{lead.email}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-xs" style={{ color: 'var(--text-dim)' }}>{t('calc.yr1SavingsLabel')}</p>
                    <p className="font-bold" style={{ color: 'var(--brand-accent)' }}>{fmt$(lead.savings)}</p>
                    <p className="text-xs" style={{ color: 'var(--text-dim)' }}>{t('calc.lead3yrTag', { amount: fmt$(lead.total3yr) })}</p>
                  </div>
                </div>
                <div className="flex gap-1 flex-wrap mb-2">
                  {[lead.sizeLabel, lead.platformLabel, t('calc.leadSpendTag', { amount: fmt$(lead.spend) }), t('calc.leadSavedTag', { pct: lead.pctBill.toFixed(1) })].map((tag) => (
                    <span key={tag} className="text-xs px-2 py-0.5 rounded-full" style={{ background: 'var(--input-bg)', color: 'var(--text-dim)' }}>{tag}</span>
                  ))}
                </div>
                <div className="flex justify-between items-center">
                  <p className="text-xs" style={{ color: 'var(--text-dim)' }}>{lead.savedAt}</p>
                  <button
                    onClick={() => onDelete(lead.id)}
                    className="text-xs px-2 py-1 rounded"
                    style={{ color: '#ef4444' }}
                  >
                    {t('calc.remove')}
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </>
  )
}

// ─── Root ──────────────────────────────────────────────────────────────────────

export default function RoiCalculator({
  shareToken = null,
  onLeadCaptured,
}: {
  /** Public presentation-share mode: authorizes send-roi-report by share token
   *  (the CC salesperson is derived server-side from the share's owner) and
   *  hides the local leads panel so a public kiosk never shows earlier
   *  visitors' contact details. */
  shareToken?: string | null
  /** Fired after a report send is requested (share analytics lead capture). */
  onLeadCaptured?: (email: string) => void
} = {}) {
  const { t, i18n } = useTranslation()
  const [state, dispatch] = useReducer(reducer, undefined, initialState)
  const [leads, setLeads] = useState<Lead[]>([])
  const [panelOpen, setPanelOpen] = useState(false)
  const [toast, setToast] = useState('')
  const [salespersonEmail, setSalespersonEmail] = useState<string | undefined>(undefined)
  const publicShare = !!shareToken

  useEffect(() => {
    if (publicShare) return
    setLeads(loadLeads())
  }, [publicShare])

  useEffect(() => {
    if (!supabase || publicShare) return
    supabase.auth.getSession().then(({ data }) => {
      setSalespersonEmail(data.session?.user?.email ?? undefined)
    })
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_e, session) => {
      setSalespersonEmail(session?.user?.email ?? undefined)
    })
    return () => subscription.unsubscribe()
  }, [publicShare])

  const showToast = useCallback((msg: string) => {
    setToast(msg)
    setTimeout(() => setToast(''), 2800)
  }, [])

  const handleDeleteLead = useCallback((id: number) => {
    const updated = leads.filter((l) => l.id !== id)
    setLeads(updated)
    saveLeads(updated)
  }, [leads])

  const handleExportCSV = useCallback(() => {
    if (!leads.length) return
    const cols = ['Name', 'Email', 'Company', 'Size', 'Platforms', 'Cloud Spend ($)', 'Yr1 Savings ($)', '3yr Savings ($)', '% Bill Saved', 'Deflection Rate', 'Growth Rate', 'Saved At']
    const rows = leads.map((l) =>
      [l.name, l.email, l.company, l.sizeLabel, l.platformLabel, l.spend.toFixed(0),
       l.savings.toFixed(0), (l.total3yr || 0).toFixed(0), l.pctBill.toFixed(1) + '%',
       l.deflectionPct + '%', l.growthRate + '%', l.savedAt
      ].map((v) => `"${String(v).replace(/"/g, '""')}"`).join(',')
    )
    const csv = [cols.join(','), ...rows].join('\n')
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url; a.download = `demostacker_leads_${new Date().toISOString().slice(0, 10)}.csv`; a.click()
    URL.revokeObjectURL(url)
    showToast(t('calc.toastCSV', { count: leads.length }))
  }, [leads, showToast])

  const buildPdfDoc = useCallback(async (contact: { firstName: string; email: string; company: string }) => {
    const results = calculateROI({
      size: state.size, platforms: state.platforms, spend: state.spend,
      aiPct: state.aiPct, consumptionPct: state.consumptionPct,
      deflectionPct: state.deflectionPct, scenario: state.scenario, growthRate: state.growthRate,
    })
    const r = state.growthRate / 100
    const yr1 = results.yr1, yr2 = yr1 * (1 + r), yr3 = yr2 * (1 + r)
    const total3yr = yr1 + yr2 + yr3
    const platLabel = state.platforms.map((p) => (p === 'other' ? t('calc.platformOther') : PLATFORM_LABELS[p])).join(' + ')
    const cp = Math.round(results.effectiveDPct * 100)
    const aiPct = state.aiPct, biPct = 100 - aiPct
    const name = contact.firstName, company = contact.company
    const dateStr = new Date().toLocaleDateString(i18n.language, { month: 'long', day: 'numeric', year: 'numeric' })

    const { jsPDF } = await import('jspdf')
    const doc = new jsPDF({ unit: 'pt', format: 'letter' })
    // ja/ko need an embedded CJK font; Latin locales keep built-in Helvetica.
    const font = await registerPdfFont(doc, i18n.language)
    const italic = font === 'helvetica' ? 'italic' : 'normal'
    const W = 612, H = 792
    const orange: [number,number,number] = [250,102,15], black: [number,number,number] = [10,10,10], white: [number,number,number] = [255,255,255]
    const gray1: [number,number,number] = [247,247,247], gray2: [number,number,number] = [155,155,155], gray3: [number,number,number] = [60,60,60], gray4: [number,number,number] = [220,220,220]
    const green: [number,number,number] = [22,163,74], red: [number,number,number] = [220,38,38]
    const orangeLight: [number,number,number] = [255,237,224]

    const rf = (x: number, y: number, w: number, h: number, rad: number, color: [number,number,number]) => {
      doc.setFillColor(...color)
      if (rad) doc.roundedRect(x, y, w, h, rad, rad, 'F'); else doc.rect(x, y, w, h, 'F')
    }
    const txt = (str: string, x: number, y: number, size: number, color: [number,number,number], align: 'left'|'center'|'right' = 'left', bold = false) => {
      doc.setFontSize(size); doc.setTextColor(...color); doc.setFont(font, bold ? 'bold' : 'normal')
      doc.text(String(str), x, y, { align })
    }
    const hbar = (x: number, y: number, w: number, h: number, pct: number, fill: [number,number,number], bg: [number,number,number]) => {
      rf(x, y, w, h, h / 2, bg)
      if (pct > 0) rf(x, y, Math.max(w * pct / 100, h), h, h / 2, fill)
    }
    const ln = (x1: number, y1: number, x2: number, y2: number, color: [number,number,number] = gray4, lw = 0.5) => {
      doc.setDrawColor(...color); doc.setLineWidth(lw); doc.line(x1, y1, x2, y2)
    }
    const sectionHeader = (label: string, y: number) => {
      rf(36, y, W - 72, 18, 0, [30, 30, 30])
      txt(label, 46, y + 12, 7.5, white, 'left', true)
      return y + 18
    }
    const footer = (pageNum: number) => {
      rf(0, H - 52, W, 52, 0, [20, 20, 20])
      rf(0, H - 52, W, 2, 0, orange)
      doc.setFontSize(14); doc.setTextColor(...orange); doc.setFont(font, 'bold')
      doc.text('DemoStacker', 36, H - 20)
      doc.setFontSize(7); doc.setTextColor(130, 130, 130); doc.setFont(font, 'normal')
      doc.text('demostacker.com', 36, H - 10)
      txt(t('calc.pdfFooterPrepared', { company }), W / 2, H - 32, 8, [120, 120, 120], 'center')
      doc.setFontSize(6.5); doc.setTextColor(100, 100, 100); doc.setFont(font, 'normal')
      doc.text(t('calc.pdfFooterDisclaimer'), W / 2, H - 20, { align: 'center', maxWidth: W - 100 })
      txt(t('calc.pdfFooterPage', { page: pageNum, year: new Date().getFullYear() }), W - 36, H - 20, 7, [110, 110, 110], 'right')
    }

    // PAGE 1
    rf(0, 0, W, H, 0, white)
    rf(0, 0, W, 80, 0, [15, 15, 15])
    rf(0, 80, W, 3, 0, orange)
    doc.setFontSize(26); doc.setTextColor(...orange); doc.setFont(font, 'bold'); doc.text('DemoStacker', 36, 54)
    txt(t('calc.pdfDocSubtitle'), 36, 68, 8.5, [150, 150, 150])
    txt(dateStr, W - 36, 38, 8, white, 'right')
    txt(t('calc.pdfConfidential', { company }), W - 36, 52, 8, [130, 130, 130], 'right')

    rf(0, 83, W, 44, 0, [245, 245, 245])
    rf(36, 91, 3, 26, 0, orange)
    txt(name, 46, 104, 11, black, 'left', true)
    txt(company, 46, 116, 8, [100, 100, 100])
    txt(t('calc.pdfTierLine', { tier: t(SEGMENT_LABEL_KEYS[state.size]), platforms: platLabel.slice(0, 30), spend: fmt$(state.spend), bi: biPct, ai: aiPct }), W - 36, 104, 7.5, [100, 100, 100], 'right')

    const heroY = 138
    rf(36, heroY, W - 72, 84, 6, orange)
    txt(t('calc.pdfEstYr1'), W / 2, heroY + 20, 7.5, white, 'center', true)
    txt(fmt$(yr1), W / 2, heroY + 62, 44, white, 'center', true)
    txt(t('calc.pdfPerYearOff', { platforms: platLabel }), W / 2, heroY + 78, 8, [255, 215, 180], 'center')

    const mw = (W - 72 - 24) / 4, mh = 58, mx = 36, metY = 234
    ;[
      { label: t('calc.pdfMetricBillReduction'), val: results.pctBill.toFixed(1) + '%', sub: t('calc.pdfMetricBillReductionSub') },
      { label: t('calc.pdfMetricTotalSpend'), val: fmt$(state.spend), sub: t('calc.pdfMetricTotalSpendSub') },
      { label: t('calc.pdfMetricQueriesDeflected'), val: fmtQ(results.deflQ), sub: t('calc.pdfMetricQueriesDeflectedSub') },
      { label: t('calc.pdfMetricCostPerQuery'), val: '$' + results.cpqBefore.toFixed(2), sub: t('calc.pdfMetricCostPerQuerySub') },
    ].forEach((m, i) => {
      const x = mx + i * (mw + 8)
      rf(x, metY, mw, mh, 4, [245, 245, 245])
      rf(x, metY, mw, 3, 0, orange)
      txt(m.label, x + mw / 2, metY + 14, 6, gray2, 'center', true)
      txt(m.val, x + mw / 2, metY + 38, 16, black, 'center', true)
      txt(m.sub, x + mw / 2, metY + 50, 6.5, gray2, 'center')
    })

    const py = 304
    sectionHeader(t('calc.pdfCumulativeTitle', { rate: state.growthRate }), py)
    const years = [
      { label: t('calc.yr1'), sav: yr1, spend: state.spend },
      { label: t('calc.yr2'), sav: yr2, spend: state.spend * (1 + r) },
      { label: t('calc.yr3'), sav: yr3, spend: state.spend * Math.pow(1 + r, 2) },
    ]
    const barW = W - 156, barX = 96
    years.forEach((y, i) => {
      const by = py + 26 + i * 32
      txt(y.label, 36, by + 13, 8, gray3, 'left', true)
      rf(barX, by, barW, 20, 3, [228, 228, 228])
      const fillColor = i === 0 ? [250, 175, 90] as [number,number,number] : i === 1 ? [250, 130, 45] as [number,number,number] : orange
      rf(barX, by, Math.max(barW * (y.sav / (yr3 * 1.08)), 6), 20, 3, fillColor)
      txt(t('calc.pdfSpendBarLabel', { amount: fmt$(y.spend) }), barX + 8, by + 13, 7.5, white, 'left', true)
      txt(t('calc.pdfSavedBarLabel', { amount: fmt$(y.sav) }), W - 36, by + 13, 8.5, orange, 'right', true)
    })

    const tb = py + 26 + 3 * 32 + 6
    rf(36, tb, W - 72, 34, 4, orangeLight)
    rf(36, tb, 3, 34, 0, orange)
    txt(t('calc.pdfTotal3yrLabel'), 48, tb + 12, 8, gray3)
    txt(fmt$(total3yr), 48, tb + 26, 11, black, 'left', true)
    txt(t('calc.pdfCompoundNote', { rate: state.growthRate }), W - 40, tb + 20, 8, gray2, 'right')

    const qy = py + 26 + 3 * 32 + 6 + 34 + 16
    sectionHeader(t('calc.pdfQueryDistTitle'), qy)
    txt(t('calc.pdfCacheLine'), 44, qy + 34, 8.5, gray3)
    txt(cp + '%', W - 36, qy + 34, 8.5, orange, 'right', true)
    hbar(44, qy + 38, W - 80, 10, cp, orange, gray4)
    txt(t('calc.pdfLiveLine'), 44, qy + 62, 8.5, gray3)
    txt((100 - cp) + '%', W - 36, qy + 62, 8.5, red, 'right', true)
    hbar(44, qy + 66, W - 80, 10, 100 - cp, red, gray4)

    const baty = qy + 88
    sectionHeader(t('calc.pdfBeforeAfterTitle'), baty)
    const baRows: [string, string, string][] = [
      [t('calc.pdfRowConsumption'), fmt$(results.consumption), fmt$(results.spendAfter)],
      [t('calc.pdfRowLiveQueries'), fmtQ(results.liveQ), fmtQ(results.liveAfterQ)],
      [t('calc.pdfRowCostPerQuery'), '$' + results.cpqBefore.toFixed(2), '$' + results.cpqAfter.toFixed(2)],
    ]
    baRows.forEach((row, i) => {
      const ry = baty + 18 + i * 26
      rf(36, ry, W - 72, 24, 0, i % 2 === 0 ? [245, 245, 245] : white)
      txt(row[0], 46, ry + 15, 8.5, gray3)
      txt(row[1], W / 2 - 16, ry + 15, 8.5, red, 'right')
      // Helvetica's WinAnsi encoding has no U+2192 arrow; › is the closest glyph it does have.
      txt(font === 'helvetica' ? '›' : '→', W / 2, ry + 15, 8, gray2, 'center')
      txt(row[2], W / 2 + 16, ry + 15, 8.5, green, 'left', true)
    })
    footer(1)

    // PAGE 2 — Next Steps
    doc.addPage()
    rf(0, 0, W, H, 0, white)
    rf(0, 0, W, 80, 0, [15, 15, 15])
    rf(0, 80, W, 3, 0, orange)
    doc.setFontSize(26); doc.setTextColor(...orange); doc.setFont(font, 'bold'); doc.text('DemoStacker', 36, 54)
    txt(t('calc.pdfPage2Subtitle'), 36, 68, 8.5, [150, 150, 150])
    txt(company, W - 36, 38, 9, white, 'right', true)
    txt(dateStr, W - 36, 52, 8, [130, 130, 130], 'right')

    doc.setFontSize(9); doc.setTextColor(...gray3); doc.setFont(font, 'normal')
    const introLines = doc.splitTextToSize(t('calc.pdfIntro', { platforms: platLabel }), W - 72)
    doc.text(introLines, 36, 106, { maxWidth: W - 72, lineHeightFactor: 1.5 })

    const goalY = 106 + introLines.length * 13.5 + 8
    const goalLabel = t('calc.pdfGoalLabel')
    doc.setFontSize(9); doc.setFont(font, 'bold')
    const goalX = Math.max(90, 48 + doc.getTextWidth(goalLabel) + 8)
    const goalText = aiPct >= 50 ? t('calc.pdfGoalHighAI') : t('calc.pdfGoalLowAI')
    doc.setFontSize(8.5); doc.setFont(font, 'normal')
    const goalLines = doc.splitTextToSize(goalText, W - goalX - 48)
    // Box grows with the translation's line count.
    const goalH = Math.max(40, goalLines.length * 12.4 + 10)
    rf(36, goalY, W - 72, goalH, 4, orangeLight)
    rf(36, goalY, 3, goalH, 0, orange)
    doc.setFontSize(9); doc.setTextColor(...orange); doc.setFont(font, 'bold')
    doc.text(goalLabel, 48, goalY + 14)
    doc.setFontSize(8.5); doc.setTextColor(...gray3); doc.setFont(font, 'normal')
    doc.text(goalLines, goalX, goalY + 14, { maxWidth: W - goalX - 48, lineHeightFactor: 1.45 })

    const stepY = goalY + goalH + 16
    const cw = (W - 72 - 20) / 3, ch = 170
    const steps = [
      { num: '1', title: t('calc.pdfStep1Title'), body: t('calc.pdfStep1Body') },
      { num: '2', title: t('calc.pdfStep2Title'), body: t('calc.pdfStep2Body') },
      { num: '3', title: t('calc.pdfStep3Title'), sub: t('calc.pdfStep3Sub'), body: t('calc.pdfStep3Body') },
    ]
    steps.forEach((step, i) => {
      const cx = 36 + i * (cw + 10)
      rf(cx, stepY, cw, ch, 4, [245, 245, 245])
      rf(cx, stepY, cw, 4, 0, orange)
      doc.setFontSize(34); doc.setTextColor(...orange); doc.setFont(font, 'bold'); doc.text(step.num, cx + 14, stepY + 46)
      doc.setFontSize(10.5); doc.setTextColor(...black); doc.setFont(font, 'bold'); doc.text(step.title, cx + 14, stepY + 66)
      if (step.sub) { doc.setFontSize(8.5); doc.setTextColor(...gray2); doc.setFont(font, italic); doc.text(step.sub, cx + 14, stepY + 78) }
      doc.setFontSize(8.5); doc.setTextColor(...gray3); doc.setFont(font, 'normal')
      const bodyLines = doc.splitTextToSize(step.body, cw - 28)
      doc.text(bodyLines, cx + 14, step.sub ? stepY + 92 : stepY + 82, { maxWidth: cw - 28, lineHeightFactor: 1.45 })
    })

    const actY = stepY + ch + 16
    sectionHeader(t('calc.pdfActionsTitle', { company: company.toUpperCase() }), actY)
    const actions = aiPct >= 50 ? [
      { n: '01', text: t('calc.pdfActionAI1') },
      { n: '02', text: t('calc.pdfActionAI2', { platforms: platLabel }) },
      { n: '03', text: t('calc.pdfActionAI3') },
      { n: '04', text: t('calc.pdfActionAI4') },
    ] : [
      { n: '01', text: t('calc.pdfActionBI1') },
      { n: '02', text: t('calc.pdfActionBI2', { platforms: platLabel }) },
      { n: '03', text: t('calc.pdfActionBI3') },
      { n: '04', text: t('calc.pdfActionBI4') },
    ]
    // Rows grow with each translation's line count.
    let ay = actY + 18
    actions.forEach((a, i) => {
      doc.setFontSize(8.5); doc.setFont(font, 'normal')
      const aLines = doc.splitTextToSize(a.text, W - 116)
      const rowH = Math.max(36, aLines.length * 11.9 + 16)
      rf(36, ay, W - 72, rowH, 0, i % 2 === 0 ? [248, 248, 248] : white)
      rf(36, ay, 3, rowH, 0, orange)
      doc.setFontSize(11); doc.setTextColor(...orange); doc.setFont(font, 'bold'); doc.text(a.n, 46, ay + 22)
      doc.setFontSize(8.5); doc.setTextColor(...gray3); doc.setFont(font, 'normal')
      doc.text(aLines, 72, ay + (aLines.length > 1 ? 16 : 22), { maxWidth: W - 116, lineHeightFactor: 1.4 })
      ay += rowH + 4
    })

    const scY = ay + 8
    rf(36, scY, W - 72, 56, 4, orange)
    txt(t('calc.pdfPotentialTitle'), W / 2, scY + 16, 9, white, 'center')
    txt(fmt$(total3yr), W / 2, scY + 36, 22, white, 'center', true)
    txt(t('calc.pdfPotentialSub', { spend: fmt$(state.spend), rate: state.growthRate, deflection: cp }), W / 2, scY + 48, 7, [255, 210, 175], 'center')

    footer(2)
    const filename = `DemoStacker_ROI_${company.replace(/[^a-zA-Z0-9]/g, '_')}_${new Date().toISOString().slice(0, 10)}.pdf`
    return { doc, filename }
  }, [state, t, i18n.language])

  const handleSaveLead = useCallback(async (contact: { firstName: string; email: string; company: string }) => {
    const seg = SEGMENTS[state.size]
    const r = state.growthRate / 100
    const results = calculateROI({
      size: state.size, platforms: state.platforms, spend: state.spend,
      aiPct: state.aiPct, consumptionPct: state.consumptionPct,
      deflectionPct: state.deflectionPct, scenario: state.scenario, growthRate: state.growthRate,
    })
    const yr2 = results.yr1 * (1 + r)
    const yr3 = yr2 * (1 + r)
    const lead: Lead = {
      id: Date.now(),
      name: contact.firstName,
      email: contact.email,
      company: contact.company,
      size: state.size,
      sizeLabel: seg.label,
      platforms: state.platforms,
      platformLabel: state.platforms.map((p) => PLATFORM_LABELS[p]).join(' + '),
      savings: results.savings,
      spend: state.spend,
      consumptionPct: state.consumptionPct,
      deflectionPct: Math.round(results.effectiveDPct * 100),
      aiPct: state.aiPct,
      biPct: 100 - state.aiPct,
      sensitivityMode: state.scenario,
      growthRate: state.growthRate,
      yr1: results.yr1,
      yr2, yr3,
      total3yr: results.yr1 + yr2 + yr3,
      pctBill: results.pctBill,
      savedAt: new Date().toLocaleString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' }),
    }

    // Save to localStorage immediately — reliable fallback regardless of email
    // outcome. Skipped on public presentation shares: a booth kiosk must never
    // accumulate visitors' contact details in the browser.
    if (!publicShare) {
      const updated = [lead, ...leads]
      setLeads(updated)
      saveLeads(updated)
    }

    // Generate PDF and send report via Supabase edge function
    showToast(t('calc.toastSendingReport'))
    try {
      const { doc, filename } = await buildPdfDoc(contact)
      const pdfBase64 = doc.output('datauristring').split(',')[1]

      if (!supabase) throw new Error('Supabase not configured')
      const { error } = await supabase.functions.invoke('send-roi-report', {
        body: {
          lead: {
            name: lead.name,
            email: lead.email,
            company: lead.company,
            size: lead.size,
            sizeLabel: lead.sizeLabel,
            platforms: lead.platforms,
            platformLabel: lead.platformLabel,
            savings: lead.savings,
            spend: lead.spend,
            pctBill: lead.pctBill,
            consumptionPct: lead.consumptionPct,
            deflectionPct: lead.deflectionPct,
            aiPct: lead.aiPct,
            biPct: lead.biPct,
            sensitivityMode: lead.sensitivityMode,
            growthRate: lead.growthRate,
            yr1: lead.yr1,
            yr2: lead.yr2,
            yr3: lead.yr3,
            total3yr: lead.total3yr,
          },
          pdfBase64,
          pdfFilename: filename,
          // Token mode derives the CC salesperson server-side (share owner).
          ...(publicShare ? { shareToken } : { salespersonEmail }),
        },
      })
      if (error) throw error
      onLeadCaptured?.(contact.email)
      showToast(t('calc.toastReportSent', { email: contact.email }))
    } catch (err) {
      console.error('Email send failed:', err)
      showToast(t('calc.toastSaveFailed'))
    }
  }, [state, leads, showToast, buildPdfDoc, salespersonEmail, publicShare, shareToken, onLeadCaptured])

  const handleExportPDF = useCallback(async (contact: { firstName: string; email: string; company: string }) => {
    try {
      const { doc, filename } = await buildPdfDoc(contact)
      doc.save(filename)
      showToast(t('calc.toastPDFDone'))
    } catch (err) {
      showToast(t('calc.toastPDFFail'))
      console.error(err)
    }
  }, [buildPdfDoc, showToast])

  return (
    <div className="h-full overflow-y-auto" style={{ background: 'var(--bg)' }}>
      <div className="max-w-2xl mx-auto px-4 py-8">
        {/* Header */}
        <div className="flex items-center justify-between mb-6">
          <div>
            <h1 className="text-2xl font-bold mb-1" style={{ color: 'var(--text)' }}>
              {t('calc.title')}
            </h1>
            <p className="text-sm" style={{ color: 'var(--text-muted)' }}>
              {t('calc.subtitle')}
            </p>
          </div>
          {!publicShare && leads.length > 0 && state.step !== 3 && (
            <button
              onClick={() => setPanelOpen(true)}
              className="text-sm px-3 py-1.5 rounded-lg font-medium transition-all flex-none"
              style={{ background: 'rgba(250, 122, 5,0.12)', border: '1px solid rgba(250, 122, 5,0.3)', color: 'var(--brand-accent)' }}
            >
              {t(leads.length === 1 ? 'calc.headerLeads_one' : 'calc.headerLeads_other', { count: leads.length })}
            </button>
          )}
        </div>

        <StepIndicator current={state.step} />

        {state.step === 1 && <Step1 state={state} dispatch={dispatch} />}
        {state.step === 2 && <Step2 state={state} dispatch={dispatch} />}
        {state.step === 3 && (
          <Step3
            state={state}
            dispatch={dispatch}
            leads={leads}
            onSaveLead={handleSaveLead}
            onOpenPanel={() => setPanelOpen(true)}
            onExportPDF={handleExportPDF}
            toast={toast}
          />
        )}
      </div>

      {panelOpen && (
        <LeadsPanel
          leads={leads}
          onClose={() => setPanelOpen(false)}
          onDelete={handleDeleteLead}
          onExportCSV={handleExportCSV}
        />
      )}
    </div>
  )
}
