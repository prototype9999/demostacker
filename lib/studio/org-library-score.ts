// Certified score — the composite that ranks org-library content. Pure module,
// no I/O: raw components come from the org_library_stats() RPC (see
// org-library-service.ts); this file is the single source of truth for how
// they combine. Precedent: scoreVisit() in analytics-service.ts, the other
// client-side weighted composite.

import type { OrgItemStats } from './org-library-service'

/** Component weights (must sum to 1). Missing components are dropped and the
 *  remaining weights renormalized, so a never-shared item can still score on
 *  peer ratings alone. */
export const SCORE_WEIGHTS = { peer: 0.5, reuse: 0.25, engagement: 0.25 } as const

/** "Top certified this quarter" falls back to all-time ranking when fewer than
 *  this many items have any current-quarter activity. */
export const QUARTER_MIN_ACTIVE_ITEMS = 3

export type ScoreWindow = 'quarter' | 'all'

export interface CertifiedScore {
  /** Composite 0–5 (one decimal), or null when no component has data. */
  score: number | null
  /** Peer star average 1–5 for the window (null = unrated). */
  peer: number | null
  /** Number of peer ratings backing `peer` in the window. */
  ratingCount: number
  /** Raw reuse — distinct org hubs containing the item (all-time). */
  reuseHubs: number
  /** Avg viewer completion 0–100 for the window (null = no engagement data). */
  engagementPct: number | null
  /** Which window the numbers describe. */
  window: ScoreWindow
}

const round1 = (n: number) => Math.round(n * 10) / 10

/**
 * Combine stats into the 0–5 Certified score.
 *   peer       — star average, used as-is.
 *   reuse      — log-normalized against the org's most-reused item, so "in 41
 *                hubs" scores high without a hardcoded ceiling.
 *   engagement — avg completion pct mapped linearly onto 0–5.
 * Reuse is all-time in both windows: hub membership is a state, not an event,
 * so it has no quarter dimension.
 */
export function certifiedScore(
  stats: OrgItemStats | undefined,
  orgMaxHubs: number,
  window: ScoreWindow,
): CertifiedScore {
  const peer = (window === 'quarter' ? stats?.ratingAvgQ : stats?.ratingAvg) ?? null
  const ratingCount = (window === 'quarter' ? stats?.ratingCountQ : stats?.ratingCount) ?? 0
  const engagementPct =
    (window === 'quarter' ? stats?.completionPctQ : stats?.completionPct) ?? null
  const reuseHubs = stats?.hubCount ?? 0

  const parts: { weight: number; value: number }[] = []
  if (peer != null) parts.push({ weight: SCORE_WEIGHTS.peer, value: peer })
  if (reuseHubs > 0 && orgMaxHubs > 0) {
    parts.push({
      weight: SCORE_WEIGHTS.reuse,
      value: (5 * Math.log(1 + reuseHubs)) / Math.log(1 + orgMaxHubs),
    })
  }
  if (engagementPct != null) {
    parts.push({ weight: SCORE_WEIGHTS.engagement, value: (5 * engagementPct) / 100 })
  }

  let score: number | null = null
  if (parts.length > 0) {
    const totalWeight = parts.reduce((s, p) => s + p.weight, 0)
    score = round1(parts.reduce((s, p) => s + p.weight * p.value, 0) / totalWeight)
  }
  return { score, peer, ratingCount, reuseHubs, engagementPct, window }
}

/** The org's max hub-reuse count — the normalization ceiling for `reuse`.
 *  (Callers hold a Map — pass `Array.from(map.values())`.) */
export function maxHubCount(stats: OrgItemStats[]): number {
  return stats.reduce((max, s) => Math.max(max, s.hubCount), 0)
}

/**
 * Pick the ranking window for "Top certified this quarter": the quarter when
 * enough items have quarter activity, otherwise all-time (sparse-data start).
 */
export function pickScoreWindow(stats: OrgItemStats[]): ScoreWindow {
  const active = stats.filter((s) => s.ratingCountQ > 0 || s.completionPctQ != null).length
  return active >= QUARTER_MIN_ACTIVE_ITEMS ? 'quarter' : 'all'
}
