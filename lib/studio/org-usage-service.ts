import type { SupabaseClient } from '@supabase/supabase-js'

// Per-member usage aggregates for the Org Admin → Usage tab, from the
// org_usage_stats() RPC (SECURITY DEFINER, admin-gated, 30-day window over
// share_events; see supabase/migrations/20260720000002_org_usage_stats.sql).
// Returns null — not an empty map — when the client is missing or the RPC
// fails, so the tab can render honest dashes instead of false zeros.

export interface MemberUsageStats {
  userId: string
  /** Unique viewer sessions on this member's share links in the window. */
  sessions: number
  totalDurationMs: number
  /** Avg per-session best progress 0–100; null = no progress-reporting sessions. */
  engagementPct: number | null
}

export async function getOrgUsageStats(
  client: SupabaseClient | null,
): Promise<Map<string, MemberUsageStats> | null> {
  if (!client) return null
  try {
    const { data, error } = await client.rpc('org_usage_stats')
    if (error) return null
    const map = new Map<string, MemberUsageStats>()
    for (const row of (data ?? []) as Record<string, unknown>[]) {
      const r = row as {
        user_id: string
        sessions: number
        total_duration_ms: number | string | null
        engagement_pct: number | string | null
      }
      // numeric/bigint columns arrive as strings through PostgREST — normalize.
      const num = (v: number | string | null) => (v == null ? null : Number(v))
      map.set(r.user_id, {
        userId: r.user_id,
        sessions: r.sessions ?? 0,
        totalDurationMs: num(r.total_duration_ms) ?? 0,
        engagementPct: num(r.engagement_pct),
      })
    }
    return map
  } catch {
    return null
  }
}
