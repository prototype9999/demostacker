import { csvFilename, downloadCsv } from '@/lib/studio/csv'
import type { ShareAnalyticsRow, ShareDetail, ViewerSummary } from '@/lib/studio/share-types'

// CSV report builders for the Analytics page. Headers are untranslated
// technical tokens on purpose — these are data files for spreadsheets/CRMs.

/** All-shares overview: one row per share. */
export function exportOverviewCsv(rows: ShareAnalyticsRow[]): void {
  downloadCsv(
    csvFilename('all shares', 'overview'),
    [
      'title', 'kind', 'audience', 'gate', 'status', 'created_at', 'viewers', 'identified_viewers',
      'anonymous_viewers', 'visits', 'avg_watch_seconds', 'total_watch_seconds', 'completion_pct',
      'first_open_at', 'first_open_by', 'last_activity_at', 'follow_up_status', 'first_open_alerts_on',
    ],
    rows.map((r) => [
      r.share.title,
      r.share.target_kind,
      r.share.audience,
      r.share.gate_mode ?? (r.share.require_email ? 'email' : 'none'),
      r.share.status,
      r.share.created_at,
      r.namedViewers.length + r.anonViewers,
      r.namedViewers.length,
      r.anonViewers,
      r.visitsCount,
      Math.round(r.avgWatchMs / 1000),
      Math.round(r.totalWatchMs / 1000),
      r.completionPct,
      r.firstOpenAt,
      r.firstOpenBy,
      r.lastActivityAt,
      r.status,
      r.notifyOnFirstOpen,
    ]),
  )
}

function viewerLabel(v: ViewerSummary | undefined): { name: string; email: string } {
  return { name: v?.name ?? '', email: v?.email ?? '' }
}

/** Per-share visits summary: one row per visit. */
export function exportVisitsCsv(detail: ShareDetail): void {
  const viewersByKey = new Map(detail.viewers.map((v) => [v.key, v]))
  const rows: unknown[][] = []
  for (const viewer of detail.viewers) {
    for (const visit of detail.visitsByViewer[viewer.key] ?? []) {
      const { name, email } = viewerLabel(viewersByKey.get(viewer.key))
      rows.push([
        name || (email ? '' : 'anonymous'),
        email,
        viewer.key,
        visit.index,
        visit.startedAt,
        Math.round(visit.durationMs / 1000),
        visit.itemsViewed.join('; '),
        visit.topics.join('; '),
        visit.score,
        visit.completed,
      ])
    }
  }
  rows.sort((a, b) => String(a[4]).localeCompare(String(b[4])))
  downloadCsv(
    csvFilename(detail.share.title, 'visits'),
    ['viewer_name', 'viewer_email', 'viewer_key', 'visit_number', 'started_at', 'duration_seconds', 'items_viewed', 'topics', 'engagement_score', 'completed'],
    rows,
  )
}

/** Per-share full activity log: one row per tracked event. */
export function exportActivityCsv(detail: ShareDetail): void {
  const rows: unknown[][] = []
  for (const viewer of detail.viewers) {
    for (const visit of detail.visitsByViewer[viewer.key] ?? []) {
      for (const e of visit.events) {
        rows.push([
          e.created_at,
          viewer.name ?? '',
          viewer.email ?? '',
          e.session_id,
          visit.index,
          e.event_type,
          e.item_id,
          e.item_title,
          e.meta?.topic_name ?? null,
          e.step_index,
          e.duration_ms,
          e.meta ? JSON.stringify(e.meta) : '',
        ])
      }
    }
  }
  rows.sort((a, b) => String(a[0]).localeCompare(String(b[0])))
  downloadCsv(
    csvFilename(detail.share.title, 'activity'),
    ['timestamp', 'viewer_name', 'viewer_email', 'session_id', 'visit_number', 'event_type', 'item_id', 'item_title', 'topic', 'step_index', 'duration_ms', 'meta'],
    rows,
  )
}
