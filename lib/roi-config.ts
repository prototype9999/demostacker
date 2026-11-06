// Per-organization ROI calculator. The page is a generic savings estimate:
// a slice of an annual amount, times a savings rate, grown over three years.
// Companies replace the labels and the rates; the maths stays the same.

export type RoiCurrency = '$' | '€' | '£' | '¥'
export type RoiScenario = 'conservative' | 'base' | 'aggressive'

export interface RoiSegment {
  id: string
  label: string
  /** Starting annual amount when this segment is picked. */
  amount: number
  min: number
  max: number
  step: number
}

export interface RoiConfig {
  title: string
  intro: string
  /** Named in the result, e.g. "estimated savings with Mosaic". */
  productName: string
  /** What the annual number is, e.g. "Annual software spend". */
  amountLabel: string
  currency: RoiCurrency
  segments: [RoiSegment, RoiSegment, RoiSegment]
  /** Percent of the annual amount the solution can affect. */
  addressablePct: number
  /** Percent of that slice saved in the base scenario. */
  savingsPct: number
  /** Three growth rates the presenter can pick, as percents. */
  growthRates: [number, number, number]
  disclaimer: string
}

export interface RoiResult {
  yr1: number
  yr2: number
  yr3: number
  total: number
  /** Year-1 savings as a percent of the annual amount. */
  pctOfAmount: number
  /** Effective savings rate after the scenario multiplier, capped. */
  ratePct: number
}

const CURRENCIES: RoiCurrency[] = ['$', '€', '£', '¥']
const SCENARIO_MULT: Record<RoiScenario, number> = {
  conservative: 0.75,
  base: 1,
  aggressive: 1.2,
}

export const DEFAULT_ROI_CONFIG: RoiConfig = {
  title: 'ROI calculator',
  intro: 'Estimate what this solution could return, starting from what you spend today.',
  productName: 'your solution',
  amountLabel: 'Annual spend',
  currency: '$',
  segments: [
    { id: 'small', label: 'Small', amount: 250_000, min: 50_000, max: 1_000_000, step: 25_000 },
    { id: 'mid', label: 'Mid-market', amount: 2_000_000, min: 500_000, max: 10_000_000, step: 100_000 },
    { id: 'enterprise', label: 'Enterprise', amount: 15_000_000, min: 5_000_000, max: 80_000_000, step: 500_000 },
  ],
  addressablePct: 40,
  savingsPct: 25,
  growthRates: [10, 20, 30],
  disclaimer: 'Estimates only. Actual results depend on your environment. This is not a guarantee.',
}

function num(v: unknown, fallback: number, min: number, max: number): number {
  const n = typeof v === 'number' ? v : typeof v === 'string' ? Number(v) : NaN
  if (!Number.isFinite(n)) return fallback
  return Math.min(max, Math.max(min, n))
}

function str(v: unknown, fallback: string, max = 240): string {
  if (typeof v !== 'string') return fallback
  const t = v.trim()
  if (!t) return fallback
  return t.slice(0, max)
}

function segment(raw: unknown, fallback: RoiSegment): RoiSegment {
  const o = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {}
  let min = num(o.min, fallback.min, 0, 1_000_000_000)
  let max = num(o.max, fallback.max, 0, 1_000_000_000)
  if (max < min) [min, max] = [max, min]
  if (max === min) max = min + fallback.step
  const step = num(o.step, fallback.step, 1, Math.max(1, max - min))
  let amount = num(o.amount, fallback.amount, min, max)
  amount = Math.round(amount / step) * step
  if (amount < min) amount = min
  if (amount > max) amount = max
  return {
    id: fallback.id,
    label: str(o.label, fallback.label, 40),
    amount,
    min,
    max,
    step,
  }
}

/** Swap the built-in English copy for the signed-in user's language. Saved configs are left alone. */
export function applyRoiLocaleDefaults(
  config: RoiConfig,
  labels: { title: string; intro: string; productName: string; amountLabel: string; disclaimer: string; segments: [string, string, string] },
): RoiConfig {
  return {
    ...config,
    title: labels.title,
    intro: labels.intro,
    productName: labels.productName,
    amountLabel: labels.amountLabel,
    disclaimer: labels.disclaimer,
    segments: config.segments.map((s, i) => ({ ...s, label: labels.segments[i] })) as RoiConfig['segments'],
  }
}

export function configIsEmpty(raw: unknown): boolean {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return true
  return Object.keys(raw as object).length === 0
}

/** Fill gaps and clamp anything a company saved. Empty input is the default. */
export function normalizeRoiConfig(raw: unknown): RoiConfig {
  const d = DEFAULT_ROI_CONFIG
  const o = raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {}
  const segs = Array.isArray(o.segments) ? o.segments : []
  const growth = Array.isArray(o.growthRates) ? o.growthRates : []
  const currency = CURRENCIES.includes(o.currency as RoiCurrency) ? (o.currency as RoiCurrency) : d.currency
  return {
    title: str(o.title, d.title, 80),
    intro: str(o.intro, d.intro, 400),
    productName: str(o.productName, d.productName, 80),
    amountLabel: str(o.amountLabel, d.amountLabel, 60),
    currency,
    segments: [
      segment(segs[0], d.segments[0]),
      segment(segs[1], d.segments[1]),
      segment(segs[2], d.segments[2]),
    ],
    addressablePct: num(o.addressablePct, d.addressablePct, 0, 100),
    savingsPct: num(o.savingsPct, d.savingsPct, 0, 95),
    growthRates: [
      num(growth[0], d.growthRates[0], 0, 100),
      num(growth[1], d.growthRates[1], 0, 100),
      num(growth[2], d.growthRates[2], 0, 100),
    ],
    disclaimer: str(o.disclaimer, d.disclaimer, 400),
  }
}

export function computeRoi(input: {
  amount: number
  addressablePct: number
  savingsPct: number
  scenario: RoiScenario
  growthRate: number
}): RoiResult {
  const amount = Math.max(0, input.amount)
  const addressable = amount * (Math.min(100, Math.max(0, input.addressablePct)) / 100)
  const ratePct = Math.min(95, Math.max(0, input.savingsPct) * SCENARIO_MULT[input.scenario])
  const yr1 = addressable * (ratePct / 100)
  const g = Math.min(100, Math.max(0, input.growthRate)) / 100
  const yr2 = yr1 * (1 + g)
  const yr3 = yr2 * (1 + g)
  return {
    yr1,
    yr2,
    yr3,
    total: yr1 + yr2 + yr3,
    pctOfAmount: amount > 0 ? (yr1 / amount) * 100 : 0,
    ratePct,
  }
}

export function formatMoney(n: number, currency: RoiCurrency): string {
  const sign = n < 0 ? '-' : ''
  const v = Math.abs(n)
  const body =
    v >= 1_000_000 ? (v / 1_000_000).toFixed(1).replace(/\.0$/, '') + 'M'
    : v >= 10_000 ? Math.round(v / 1_000) + 'K'
    : Math.round(v).toLocaleString('en-US')
  return currency === '¥' ? `${sign}¥${body}` : `${sign}${currency}${body}`
}
