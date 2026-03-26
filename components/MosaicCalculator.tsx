'use client'

import { useReducer, useMemo } from 'react'
import {
  SEGMENTS, PLATFORM_LABELS, SENSITIVITY, GROWTH_RATES,
  type SegmentKey, type ScenarioKey,
  calculateROI, getDefaultSpend, getPlatformInsight,
  fmt$,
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
        borderTop: '2px solid var(--brand-orange)',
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
        <span className="text-sm font-semibold tabular-nums" style={{ color: 'var(--brand-orange)' }}>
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

const STEP_LABELS = ['Company Profile', 'Workload Details', 'Your ROI']

function StepIndicator({ current }: { current: number }) {
  return (
    <div className="flex items-center gap-2 mb-8">
      {STEP_LABELS.map((label, i) => {
        const n = i + 1
        const active = n === current
        const done = n < current
        return (
          <div key={n} className="flex items-center gap-2">
            <div
              className="flex items-center justify-center w-7 h-7 rounded-full text-sm font-bold transition-all"
              style={{
                background: active || done ? 'var(--brand-orange)' : 'var(--surface)',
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
            {i < STEP_LABELS.length - 1 && (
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

function Step1({
  state,
  dispatch,
}: {
  state: WizardState
  dispatch: React.Dispatch<Action>
}) {
  const seg = SEGMENTS[state.size]
  const platformInsight = getPlatformInsight(state.platforms)

  return (
    <div className="flex flex-col gap-6">
      {/* Size selector */}
      <CardWithAccent>
        <SectionLabel>Company Size</SectionLabel>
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
                  background: active ? 'rgba(200,117,48,0.15)' : 'var(--input-bg)',
                  border: active ? '1.5px solid var(--brand-orange)' : '1px solid var(--border)',
                  color: active ? 'var(--brand-orange)' : 'var(--text-muted)',
                }}
              >
                <span className="text-2xl">{s.icon}</span>
                <span className="font-semibold text-sm" style={{ color: active ? 'var(--brand-orange)' : 'var(--text)' }}>{s.label}</span>
                <span className="text-xs" style={{ color: 'var(--text-dim)' }}>{s.spendRange}</span>
              </button>
            )
          })}
        </div>
      </CardWithAccent>

      {/* Platform selector */}
      <CardWithAccent>
        <SectionLabel>Cloud Data Platform(s)</SectionLabel>
        <div className="grid grid-cols-3 gap-2">
          {PLATFORMS.map(({ key, label }) => {
            const active = state.platforms.includes(key)
            return (
              <button
                key={key}
                onClick={() => dispatch({ type: 'TOGGLE_PLATFORM', platform: key })}
                className="px-3 py-2 rounded-lg text-sm font-medium transition-all"
                style={{
                  background: active ? 'rgba(200,117,48,0.15)' : 'var(--input-bg)',
                  border: active ? '1.5px solid var(--brand-orange)' : '1px solid var(--border)',
                  color: active ? 'var(--brand-orange)' : 'var(--text-muted)',
                }}
              >
                {label}
              </button>
            )
          })}
        </div>
        {state.platforms.length > 1 && (
          <p className="mt-3 text-xs" style={{ color: 'var(--text-dim)' }}>
            ✓ {state.platforms.map((p) => PLATFORM_LABELS[p]).join(' + ')} — spend defaulted to {state.platforms.length >= 3 ? '2.2' : '1.6'}× baseline
          </p>
        )}
        {platformInsight && (
          <div
            className="mt-3 p-3 rounded-lg text-xs leading-relaxed"
            style={{ background: 'rgba(200,117,48,0.07)', border: '1px solid rgba(200,117,48,0.2)', color: 'var(--text-muted)' }}
            dangerouslySetInnerHTML={{ __html: platformInsight }}
          />
        )}
      </CardWithAccent>

      {/* Spend slider */}
      <CardWithAccent>
        <SectionLabel>Annual Cloud Spend</SectionLabel>
        <SliderRow
          label="Total annual spend across selected platforms"
          value={state.spend}
          min={seg.spendMin}
          max={seg.spendMax}
          step={seg.spendStep}
          suffix="$"
          onChange={(v) => dispatch({ type: 'SET_SPEND', spend: v })}
          hint={`Range: ${fmt$(seg.spendMin)} – ${fmt$(seg.spendMax)}`}
        />
      </CardWithAccent>

      <button
        onClick={() => dispatch({ type: 'GO_TO_STEP', step: 2 })}
        className="w-full py-3 rounded-xl font-semibold text-white transition-all hover:opacity-90"
        style={{ background: 'var(--brand-orange)' }}
      >
        Next: Workload Details →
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
  return (
    <div className="flex flex-col gap-6">
      {/* Workload mix */}
      <CardWithAccent>
        <SectionLabel>Workload Mix</SectionLabel>
        <SliderRow
          label="AI workload percentage"
          value={state.aiPct}
          min={0} max={100}
          suffix="%"
          onChange={(v) => dispatch({ type: 'SET_AI_PCT', aiPct: v })}
          hint={`${100 - state.aiPct}% BI / Dashboards + ${state.aiPct}% AI / Agents`}
        />
        {state.aiPct >= 20 && (
          <div
            className="mt-3 p-3 rounded-lg text-xs leading-relaxed"
            style={{ background: 'rgba(200,117,48,0.07)', border: '1px solid rgba(200,117,48,0.2)', color: 'var(--text-muted)' }}
          >
            {state.aiPct >= 50
              ? `At ${state.aiPct}% AI mix, agents re-query every run — Mosaic adds up to +${Math.round(state.aiPct / 100 * 15)}pp deflection bonus.`
              : `AI agents re-query without caching awareness — adds +${Math.round(state.aiPct / 100 * 15)}pp to deflection rate.`}
          </div>
        )}
      </CardWithAccent>

      {/* Advanced: consumption + deflection */}
      <CardWithAccent>
        <SectionLabel>Advanced Settings</SectionLabel>
        <div className="flex flex-col gap-5">
          <SliderRow
            label="Data access layer % of total spend"
            value={state.consumptionPct}
            min={10} max={70}
            suffix="%"
            onChange={(v) => dispatch({ type: 'SET_CONSUMPTION_PCT', pct: v })}
            hint="Portion of cloud spend attributable to query/compute layer (default set by segment)"
          />
          <SliderRow
            label="Expected cache deflection rate"
            value={state.deflectionPct}
            min={10} max={95}
            suffix="%"
            onChange={(v) => dispatch({ type: 'SET_DEFLECTION_PCT', pct: v })}
            hint="% of queries Mosaic can serve from cache (default set by segment benchmarks)"
          />
        </div>
      </CardWithAccent>

      {/* Scenario + growth */}
      <CardWithAccent>
        <SectionLabel>Scenario & Growth Rate</SectionLabel>
        <div className="flex flex-col gap-4">
          <div>
            <p className="text-sm mb-2" style={{ color: 'var(--text-muted)' }}>Savings scenario</p>
            <div className="flex gap-2">
              {(Object.keys(SENSITIVITY) as ScenarioKey[]).map((key) => (
                <button
                  key={key}
                  onClick={() => dispatch({ type: 'SET_SCENARIO', scenario: key })}
                  className="flex-1 py-2 px-3 rounded-lg text-sm font-medium capitalize transition-all"
                  style={{
                    background: state.scenario === key ? 'rgba(200,117,48,0.15)' : 'var(--input-bg)',
                    border: state.scenario === key ? '1.5px solid var(--brand-orange)' : '1px solid var(--border)',
                    color: state.scenario === key ? 'var(--brand-orange)' : 'var(--text-muted)',
                  }}
                >
                  {key}
                </button>
              ))}
            </div>
            <p className="mt-2 text-xs" style={{ color: 'var(--text-dim)' }}>
              {SENSITIVITY[state.scenario].label}
            </p>
          </div>

          <div>
            <p className="text-sm mb-2" style={{ color: 'var(--text-muted)' }}>Annual cloud spend growth</p>
            <div className="flex gap-2">
              {GROWTH_RATES.map((rate) => (
                <button
                  key={rate}
                  onClick={() => dispatch({ type: 'SET_GROWTH', rate })}
                  className="flex-1 py-2 px-3 rounded-lg text-sm font-medium transition-all"
                  style={{
                    background: state.growthRate === rate ? 'rgba(200,117,48,0.15)' : 'var(--input-bg)',
                    border: state.growthRate === rate ? '1.5px solid var(--brand-orange)' : '1px solid var(--border)',
                    color: state.growthRate === rate ? 'var(--brand-orange)' : 'var(--text-muted)',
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
          ← Back
        </button>
        <button
          onClick={() => dispatch({ type: 'GO_TO_STEP', step: 3 })}
          className="flex-1 py-3 rounded-xl font-semibold text-white transition-all hover:opacity-90"
          style={{ background: 'var(--brand-orange)' }}
        >
          See My Results →
        </button>
      </div>
    </div>
  )
}

// ─── Step 3 placeholder (will be replaced in next commit) ─────────────────────

function Step3Placeholder({
  state,
  dispatch,
}: {
  state: WizardState
  dispatch: React.Dispatch<Action>
}) {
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

  return (
    <div className="flex flex-col gap-6">
      {/* Scenario pills */}
      <Card>
        <div className="flex gap-2 mb-2">
          {(Object.keys(SENSITIVITY) as ScenarioKey[]).map((key) => (
            <button
              key={key}
              onClick={() => dispatch({ type: 'SET_SCENARIO', scenario: key })}
              className="flex-1 py-2 px-3 rounded-lg text-sm font-medium capitalize transition-all"
              style={{
                background: state.scenario === key ? 'rgba(200,117,48,0.15)' : 'var(--input-bg)',
                border: state.scenario === key ? '1.5px solid var(--brand-orange)' : '1px solid var(--border)',
                color: state.scenario === key ? 'var(--brand-orange)' : 'var(--text-muted)',
              }}
            >
              {key}
            </button>
          ))}
        </div>
        <p className="text-xs" style={{ color: 'var(--text-dim)' }}>{SENSITIVITY[state.scenario].label}</p>
      </Card>

      {/* Savings hero */}
      <div
        className="rounded-2xl p-8 text-center"
        style={{ background: 'linear-gradient(135deg, #C87530, #a85c20)' }}
      >
        <p className="text-sm font-semibold text-white/70 uppercase tracking-widest mb-2">Estimated Year 1 Savings</p>
        <p className="text-6xl font-bold text-white mb-1">{fmt$(results.yr1)}</p>
        <p className="text-sm text-white/60">
          per year — {results.pctBill.toFixed(1)}% of your {fmt$(state.spend)} cloud spend
        </p>
        <p className="text-xs text-white/40 mt-2">
          Range: {fmt$(results.confLow)} – {fmt$(results.confHigh)}
        </p>
      </div>

      {/* Metrics grid */}
      <div className="grid grid-cols-2 gap-3">
        {[
          { label: 'Bill Reduction', value: results.pctBill.toFixed(1) + '%', sub: 'of total spend' },
          { label: 'Queries Deflected', value: String(Math.round(results.deflQ / 1000)) + 'K', sub: 'per year from cache' },
          { label: '3-Year Total', value: fmt$(results.total3yr), sub: 'cumulative savings' },
          { label: 'Cost / Query', value: '$' + results.cpqBefore.toFixed(2), sub: 'before Mosaic' },
        ].map(({ label, value, sub }) => (
          <CardWithAccent key={label}>
            <p className="text-xs font-semibold uppercase tracking-wider mb-1" style={{ color: 'var(--text-dim)' }}>{label}</p>
            <p className="text-2xl font-bold" style={{ color: 'var(--text)' }}>{value}</p>
            <p className="text-xs mt-0.5" style={{ color: 'var(--text-dim)' }}>{sub}</p>
          </CardWithAccent>
        ))}
      </div>

      {/* 3-Year projection bars */}
      <CardWithAccent>
        <SectionLabel>3-Year Cumulative Savings ({state.growthRate}% annual growth)</SectionLabel>
        <div className="flex flex-col gap-3">
          {[
            { label: 'Year 1', sav: results.yr1, spend: state.spend },
            { label: 'Year 2', sav: results.yr2, spend: state.spend * (1 + state.growthRate / 100) },
            { label: 'Year 3', sav: results.yr3, spend: state.spend * Math.pow(1 + state.growthRate / 100, 2) },
          ].map(({ label, sav, spend: yr_spend }, i) => {
            const pct = results.yr3 > 0 ? Math.round((sav / results.yr3) * 100) : 0
            const barOpacity = [0.5, 0.75, 1][i]
            return (
              <div key={label} className="flex items-center gap-3">
                <span className="text-xs w-12 flex-none" style={{ color: 'var(--text-muted)' }}>{label}</span>
                <div className="flex-1 rounded-full overflow-hidden" style={{ background: 'var(--border)', height: '24px' }}>
                  <div
                    className="h-full rounded-full flex items-center px-2 transition-all"
                    style={{ width: `${Math.max(pct, 5)}%`, background: `rgba(200,117,48,${barOpacity})` }}
                  >
                    <span className="text-xs text-white/70">{fmt$(yr_spend)} spend</span>
                  </div>
                </div>
                <span className="text-sm font-semibold w-16 text-right" style={{ color: 'var(--brand-orange)' }}>{fmt$(sav)}</span>
              </div>
            )
          })}
        </div>
        <div className="mt-4 pt-4 flex justify-between items-center" style={{ borderTop: '1px solid var(--border)' }}>
          <span className="text-sm font-semibold" style={{ color: 'var(--text-muted)' }}>3-Year Total Savings</span>
          <span className="text-2xl font-bold" style={{ color: 'var(--brand-orange)' }}>{fmt$(results.total3yr)}</span>
        </div>
      </CardWithAccent>

      <p className="text-xs text-center" style={{ color: 'var(--text-dim)' }}>
        Lead capture & PDF export coming in next update
      </p>

      <button
        onClick={() => dispatch({ type: 'GO_TO_STEP', step: 2 })}
        className="px-6 py-3 rounded-xl font-semibold transition-all self-start"
        style={{ background: 'var(--surface)', border: '1px solid var(--border)', color: 'var(--text-muted)' }}
      >
        ← Adjust Settings
      </button>
    </div>
  )
}

// ─── Root ──────────────────────────────────────────────────────────────────────

export default function MosaicCalculator() {
  const [state, dispatch] = useReducer(reducer, undefined, initialState)

  return (
    <div className="h-full overflow-y-auto" style={{ background: 'var(--bg)' }}>
      <div className="max-w-2xl mx-auto px-4 py-8">
        {/* Header */}
        <div className="mb-6">
          <h1 className="text-2xl font-bold mb-1" style={{ color: 'var(--text)' }}>
            Mosaic ROI Calculator
          </h1>
          <p className="text-sm" style={{ color: 'var(--text-muted)' }}>
            Estimate your cloud query cost savings with semantic-layer caching
          </p>
        </div>

        <StepIndicator current={state.step} />

        {state.step === 1 && <Step1 state={state} dispatch={dispatch} />}
        {state.step === 2 && <Step2 state={state} dispatch={dispatch} />}
        {state.step === 3 && <Step3Placeholder state={state} dispatch={dispatch} />}
      </div>
    </div>
  )
}
