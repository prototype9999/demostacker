import type { DemoEvent } from '@/lib/types'
import type { BrandSnapshot } from './brand-types'
import type { HubSnapshot } from './hub-types'

// Data model for the Sharing & Analytics feature. Mirrors the `shares`,
// `share_recipients` and `share_events` tables (20260613000001_create_shares.sql;
// 'hub' target added by 20260705000001_content_hubs.sql).

export type ShareTargetKind = 'demo' | 'stack' | 'hub'
export type ShareAudience = 'public' | 'invite'
export type ShareStatus = 'active' | 'revoked'
/** What a public link asks the viewer for before opening. */
export type ShareGateMode = 'none' | 'email' | 'name_email'

/** A tracked share link pointing at a demo (live ref) or a stack (snapshot). */
export interface Share {
  id: string
  user_id: string
  demo_id?: string | null
  /** A frozen DemoEvent for stack shares (null for demo shares). */
  stack_snapshot?: DemoEvent | null
  /** The hub row a hub share points at (live ref for matching/analytics). */
  hub_id?: string | null
  /** A frozen HubSnapshot for hub shares. */
  hub_snapshot?: HubSnapshot | null
  target_kind: ShareTargetKind
  audience: ShareAudience
  title: string
  share_token: string
  /** Optional readable custom link, resolved alongside share_token. */
  slug?: string | null
  brand_profile_id?: string | null
  /** Frozen brand fields rendered by the anon recipient page (Phase 2). */
  brand_snapshot?: BrandSnapshot | null
  /** When set, the link stops resolving after this instant. */
  expires_at?: string | null
  /** Public links with this set force the viewer to enter an email (lead gate).
   *  Kept in sync with gate_mode for older clients. */
  require_email?: boolean
  /** Viewer gate: nothing, email only, or name + email. */
  gate_mode?: ShareGateMode
  status: ShareStatus
  created_at: string
  updated_at: string
}

/** An invited recipient on an `invite` share. */
export interface ShareRecipient {
  id: string
  share_id: string
  email: string
  name?: string | null
  company?: string | null
  recipient_token?: string
  invited_at: string
  first_opened_at?: string | null
  last_opened_at?: string | null
}

export type ShareEventType = 'open' | 'step_view' | 'complete' | 'return' | 'lead_capture'

/** A single tracking event emitted by the recipient player. */
export interface ShareEvent {
  id?: number
  share_id: string
  recipient_id?: string | null
  session_id: string
  email?: string | null
  /** Captured by the name+email gate (open/return events). */
  viewer_name?: string | null
  event_type: ShareEventType
  step_index?: number | null
  duration_ms?: number | null
  created_at?: string
}

/** What the recipient welcome page resolves a token into. */
export interface ResolvedShare {
  share: Share
  /** Present when the link was a per-recipient invite token. */
  recipient?: { id: string; email: string; name?: string | null } | null
}

export type AnalyticsRange = '7d' | '30d' | 'all'
export type FollowUpStatus = 'hot' | 'engaged' | 'stalled' | 'none'

/** Per-share rollup used by the dashboard table + follow-up queue. */
export interface ShareAnalyticsRow {
  share: Share
  /** Invited recipient count (invite shares). */
  recipientsTotal: number
  /** Distinct recipients/sessions that opened. */
  opens: number
  /** Distinct anonymous sessions (public shares). */
  views: number
  avgWatchMs: number
  totalWatchMs: number
  /** 0..100 share of viewers that reached the `complete` event. */
  completionPct: number
  lastActivityAt?: string | null
  status: FollowUpStatus
  /** Recipient/company subtitle, or null for public links. */
  recipientLabel: string | null
}

/** KPI card values, computed for the selected range with deltas vs the prior period. */
export interface ShareKpis {
  activeShares: number
  activeSharesDelta: number
  openRatePct: number
  openRateDeltaPts: number
  avgWatchMs: number
  avgWatchDeltaMs: number
  needFollowUp: number
  unopened: number
  stalled: number
}

export interface ShareAnalytics {
  kpis: ShareKpis
  rows: ShareAnalyticsRow[]
}
