// Pure calculation engine ported from mosaic_calculator.html

export const SEGMENTS = {
  small: {
    label: 'Starter',
    icon: '🏢',
    spendMid: 500_000,
    spendRange: '$100K–$1M',
    spendMin: 100_000,
    spendMax: 1_000_000,
    spendStep: 50_000,
    consumptionPct: 25,
    deflectionPct: 50,
    avgTotal: 227_167,
    avgLive: 174_563,
  },
  medium: {
    label: 'Growth',
    icon: '🏙️',
    spendMid: 5_000_000,
    spendRange: '$1M–$10M',
    spendMin: 1_000_000,
    spendMax: 10_000_000,
    spendStep: 100_000,
    consumptionPct: 37.5,
    deflectionPct: 65,
    avgTotal: 3_119_473,
    avgLive: 1_815_574,
  },
  large: {
    label: 'Enterprise',
    icon: '🌐',
    spendMid: 20_000_000,
    spendRange: '$10M–$50M',
    spendMin: 10_000_000,
    spendMax: 50_000_000,
    spendStep: 1_000_000,
    consumptionPct: 50,
    deflectionPct: 80,
    avgTotal: 46_193_753,
    avgLive: 21_723_419,
  },
} as const

export type SegmentKey = keyof typeof SEGMENTS

export const PLATFORM_SPEND_MOD: Record<string, number> = {
  snowflake: 1.0,
  databricks: 1.0,
  bigquery: 0.85,
  synapse: 0.8,
  redshift: 0.9,
  other: 0.8,
}

export const PLATFORM_LABELS: Record<string, string> = {
  snowflake: 'Snowflake',
  databricks: 'Databricks',
  bigquery: 'BigQuery',
  synapse: 'Azure Synapse',
  redshift: 'AWS Redshift',
  other: 'Other',
}

export const PLATFORM_COUNT_MOD: Record<number, number> = { 1: 1.0, 2: 1.6, 3: 2.2 }

export const SENSITIVITY = {
  conservative: { deflMult: 0.75, label: 'Conservative — expect 25% lower deflection than benchmark.' },
  base: { deflMult: 1.0, label: 'Base case — 500+ customer benchmark.' },
  aggressive: { deflMult: 1.2, label: 'Aggressive — 20% above benchmark. Ideal for AI-heavy workloads.' },
} as const

export type ScenarioKey = keyof typeof SENSITIVITY

export const GROWTH_RATES = [15, 25, 35] as const

export const LS_KEY = 'mosaic_leads_v3'

export interface CalcInputs {
  size: SegmentKey
  platforms: string[]
  spend: number
  aiPct: number
  consumptionPct: number  // data access %
  deflectionPct: number   // base deflection %
  scenario: ScenarioKey
  growthRate: number
}

export interface CalcResults {
  consumption: number
  savings: number
  spendAfter: number
  pctBill: number
  effectiveDPct: number
  totalQ: number
  liveQ: number
  deflQ: number
  liveAfterQ: number
  cpqBefore: number
  cpqAfter: number
  aiBonus: number
  // 3-year
  yr1: number
  yr2: number
  yr3: number
  total3yr: number
  // cost of inaction
  inactionYr1: number
  inactionYr2: number
  inactionYr3: number
  // confidence band
  confLow: number
  confHigh: number
  // AI panel
  aiSpendNow: number
  aiSpendYr3: number
  // variable -> predictable
  consumptionYr3: number
  spendAfterYr3: number
}

export function getEffectiveDeflection(baseDPct: number, aiPct: number, scenario: ScenarioKey): number {
  const aiBonus = (aiPct / 100) * 0.15
  const rawDefl = Math.min(0.95, baseDPct + aiBonus)
  const sensMult = SENSITIVITY[scenario].deflMult
  return Math.min(0.95, rawDefl * sensMult)
}

export function getPlatformMultiplier(platforms: string[]): number {
  let total = 0
  platforms.forEach((p) => { total += PLATFORM_SPEND_MOD[p] ?? 1.0 })
  return Math.min(total, 2.0)
}

export function getPlatformCountMultiplier(platforms: string[]): number {
  const n = platforms.length
  return PLATFORM_COUNT_MOD[Math.min(n, 3)] ?? 2.2
}

export function getDefaultSpend(size: SegmentKey, platforms: string[]): number {
  const seg = SEGMENTS[size]
  const mult = getPlatformCountMultiplier(platforms)
  return Math.min(seg.spendMax, Math.max(seg.spendMin, seg.spendMid * mult))
}

export function calculateROI(inputs: CalcInputs): CalcResults {
  const seg = SEGMENTS[inputs.size]
  const cPct = inputs.consumptionPct / 100
  const baseDPct = inputs.deflectionPct / 100
  const dPct = getEffectiveDeflection(baseDPct, inputs.aiPct, inputs.scenario)
  const aiBonus = Math.round((inputs.aiPct / 100) * 15)

  const consumption = inputs.spend * cPct
  const savings = consumption * dPct
  const spendAfter = consumption * (1 - dPct)
  const pctBill = (savings / inputs.spend) * 100

  const ratio = inputs.spend / seg.spendMid
  const liveQ = seg.avgLive * ratio
  const totalQ = seg.avgTotal * ratio
  const deflQ = totalQ * dPct
  const liveAfterQ = liveQ * (1 - dPct)
  const cpqBefore = consumption / liveQ
  const cpqAfter = cpqBefore * (1 - dPct)

  const r = inputs.growthRate / 100
  const yr1 = savings
  const yr2 = yr1 * (1 + r)
  const yr3 = yr2 * (1 + r)

  // Confidence band (ignores AI bonus for conservative; full for aggressive)
  const conservativeSav = consumption * Math.min(0.95, baseDPct * SENSITIVITY.conservative.deflMult)
  const aggressiveSav = consumption * Math.min(0.95, (baseDPct + inputs.aiPct / 100 * 0.15) * SENSITIVITY.aggressive.deflMult)

  const aiSpendNow = consumption * (inputs.aiPct / 100)
  const aiSpendYr3 = aiSpendNow * (1 + r) * (1 + r)

  const consumptionYr3 = consumption * (1 + r) * (1 + r)
  const spendAfterYr3 = spendAfter * (1 + r) * (1 + r)

  return {
    consumption, savings, spendAfter, pctBill, effectiveDPct: dPct,
    totalQ, liveQ, deflQ, liveAfterQ, cpqBefore, cpqAfter, aiBonus,
    yr1, yr2, yr3, total3yr: yr1 + yr2 + yr3,
    inactionYr1: inputs.spend,
    inactionYr2: inputs.spend * (1 + r),
    inactionYr3: inputs.spend * (1 + r) * (1 + r),
    confLow: Math.min(conservativeSav, aggressiveSav),
    confHigh: Math.max(conservativeSav, aggressiveSav),
    aiSpendNow, aiSpendYr3,
    consumptionYr3, spendAfterYr3,
  }
}

export function fmt$(n: number): string {
  if (n >= 1_000_000) return '$' + (n / 1_000_000).toFixed(n >= 10_000_000 ? 0 : 1) + 'M'
  if (n >= 1_000) return '$' + Math.round(n / 1_000) + 'K'
  return '$' + n.toFixed(0)
}

export function fmtQ(n: number): string {
  if (n >= 1_000_000) return (n / 1_000_000).toFixed(1) + 'M'
  if (n >= 1_000) return Math.round(n / 1_000) + 'K'
  return n.toFixed(0)
}

export function getPlatformInsight(platforms: string[]): string {
  if (platforms.includes('snowflake') && !platforms.includes('databricks')) {
    return '<strong>Snowflake detected:</strong> Every BI query, dashboard refresh, and AI agent call consumes virtual warehouse credits — even when the answer hasn\'t changed. Mosaic intercepts before the credit meter starts.'
  }
  if (platforms.includes('databricks') && !platforms.includes('snowflake')) {
    return '<strong>Databricks Serverless detected:</strong> Your all-in cost includes compute — every query your BI tools and AI agents fire hits your bill directly. Mosaic intercepts that before DBUs are consumed.'
  }
  if (platforms.includes('bigquery')) {
    return '<strong>BigQuery detected:</strong> Slot costs and on-demand bytes processed add up with every redundant query. Mosaic\'s cache-first architecture eliminates repeated scans across BI, apps, and AI pipelines.'
  }
  if (platforms.length > 1 || platforms.includes('synapse') || platforms.includes('redshift')) {
    return '<strong>Multi-platform environment:</strong> Each warehouse charges separately for the same logical answer. Mosaic unifies the semantic layer so a result computed once is served everywhere — at zero marginal cloud cost.'
  }
  return ''
}

export function getAIVariabilityNote(aiPct: number): string {
  if (aiPct >= 50) {
    return '<strong>Your workload is AI-majority.</strong> Every new model, agent pipeline, or LLM integration you add fires fresh queries — with no awareness of what was already computed. That repetition is pure cost. Mosaic makes AI agents cache-aware, turning variable cloud charges into a predictable fixed layer.'
  }
  if (aiPct >= 20) {
    return '<strong>BI is predictable. AI is not.</strong> Dashboards refresh on a schedule — AI agents re-query every run, fan out across pipelines, and have no idea the answer already exists. Each call is a fresh charge. Mosaic intercepts that pattern before it compounds.'
  }
  return '<strong>Your workload is mostly BI today.</strong> As you add AI agents, copilots, and GenAI features, those workloads will query your warehouse unpredictably — and without a semantic layer, every agent call hits your cloud bill directly.'
}

export interface Lead {
  id: number
  name: string
  email: string
  company: string
  size: SegmentKey
  sizeLabel: string
  platforms: string[]
  platformLabel: string
  savings: number
  spend: number
  pctBill: number
  consumptionPct: number
  deflectionPct: number
  aiPct: number
  biPct: number
  sensitivityMode: ScenarioKey
  growthRate: number
  yr1: number
  yr2: number
  yr3: number
  total3yr: number
  savedAt: string
}

export function loadLeads(): Lead[] {
  try {
    const raw = localStorage.getItem(LS_KEY)
    if (raw) return JSON.parse(raw) as Lead[]
  } catch {}
  return []
}

export function saveLeads(leads: Lead[]): void {
  try {
    localStorage.setItem(LS_KEY, JSON.stringify(leads))
  } catch {}
}
