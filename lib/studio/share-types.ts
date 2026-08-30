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

/** Where a presentation landing button points. */
export type SharePresentButtonTarget = 'demos' | 'roi' | 'hub' | 'url'

/** One configurable landing CTA / nav entry on a presentation share. */
export interface SharePresentButton {
  id: string
  /** Owner-authored button text (data, like hub copy — not translated). */
  label: string
  target: SharePresentButtonTarget
  /** target 'hub' — another stack's hub id; its frozen snapshot lives in
   *  SharePresentation.hubs under the same key. */
  hub_id?: string
  /** target 'url' — external link, opened in a new tab (http/https only). */
  url?: string
}

/** Presentation ("event booth") mode for stack hub shares: the link opens on
 *  the landing screen with an always-visible navigation. `buttons` configures
 *  the landing CTAs and nav entries; when absent, viewers get the original
 *  Explore Demos (+ Calculate ROI when `roi`) pair. `roi` is kept in sync with
 *  the buttons (any 'roi' target) — it gates the public send-roi-report path
 *  and is stamped only when the owner's org has the `calculator` feature.
 *  Null/absent on the share = normal link. */
export interface SharePresentation {
  roi?: boolean
  buttons?: SharePresentButton[]
  /** Frozen snapshots for 'hub' buttons, keyed by hub id — re-frozen by the
   *  Share dialog on open, like the share's own hub_snapshot. */
  hubs?: Record<string, HubSnapshot>
}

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
  /** Gate allowlist: the viewer's email must be on one of these domains (or a
   *  subdomain) to pass. Null/empty = any domain. Only ever the domains the
   *  creator explicitly entered — these are shown to blocked viewers. */
  allowed_email_domains?: string[] | null
  /** The creator's own email domain: silently passes the gate alongside the
   *  allowlist, but is NEVER shown to viewers (leads could fabricate a passing
   *  email with it). Kept fresh by the Share dialog on save. */
  owner_email_domain?: string | null
  /** Send the owner an in-app + email alert when a viewer first opens this share. */
  notify_on_first_open?: boolean
  /** Event presentation mode (stack hub shares only); null = normal link. */
  presentation?: SharePresentation | null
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

export type ShareEventType =
  | 'open'
  | 'step_view'
  | 'complete'
  | 'return'
  | 'lead_capture'
  /** Viewer clicked into a hub item / topic (carries item_id + item_title). */
  | 'item_open'
  /** Video watch milestone; meta.pct is the quartile reached (25|50|75|100). */
  | 'item_progress'
  /** Viewer opened a downloadable item (pdf/slides); meta.kind = content type. */
  | 'download'
  /** Viewer clicked a CTA/link on the hub page; meta.slot/href describe it. */
  | 'cta_click'
  /** Viewer sent a question via the ask-a-question popup (content delivered
   *  through notify-hub-question, not stored on the event). */
  | 'question_submit'

/** Small jsonb payload on share_events (20260710000001_share_activity_analytics.sql). */
export interface ShareEventMeta {
  /** Captured once on open/return — coarse client context, stored as data. */
  device?: string
  referrer?: string
  /** IANA timezone as a privacy-friendly coarse location (no IP geolocation). */
  tz?: string
  lang?: string
  /** Action payloads. */
  pct?: number
  href?: string
  slot?: string
  kind?: string
  topic_id?: string
  topic_name?: string
  mode?: 'overlay' | 'newtab'
}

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
  /** Which hub item the event (or heartbeat window) belongs to. */
  item_id?: string | null
  item_title?: string | null
  meta?: ShareEventMeta | null
  created_at?: string
}

// ─── Session replay (Analytics phase 2) ──────────────────────────────────────

/** m = pointer move · s = scroll (y is the scroll fraction) · c = click. */
export type ReplaySampleKind = 'm' | 's' | 'c'

/** One coalesced interaction sample; x/y normalized 0..1000 of the viewport. */
export interface ReplaySample {
  /** ms offset from the batch's base_ms. */
  t: number
  k: ReplaySampleKind
  x: number
  y: number
}

/** A flushed batch of samples (share_replay_batches row). */
export interface ShareReplayBatch {
  share_id: string
  recipient_id?: string | null
  session_id: string
  seq: number
  base_ms: number
  viewport_w?: number | null
  viewport_h?: number | null
  samples: ReplaySample[]
}

/** A cursor/scroll/click point on the assembled visit timeline (t = ms from
 *  visit start; x/y are 0..1 fractions of the viewport). */
export interface ReplayPoint {
  t: number
  x: number
  y: number
}

/** Which hub item is on screen over a span of the replay. */
export interface ReplayScene {
  fromMs: number
  toMs: number
  itemId: string | null
  title: string
  topic: string | null
  kind: string | null
  thumbnailUrl: string | null
  /** Peak video watch percentage reached while this scene was open. */
  maxPct: number
}

/** A labeled moment on the scrubber (item open, download, completion…). */
export interface ReplayMarker {
  t: number
  kind: 'open' | 'item' | 'download' | 'cta' | 'complete' | 'lead'
  label: string
}

/** Everything the ReplayPlayer needs to reconstruct one visit. */
export interface VisitReplay {
  visitIndex: number
  durationMs: number
  /** viewport width / height, for the aspect-locked stage (defaults to 16/10). */
  aspect: number
  cursor: ReplayPoint[]
  clicks: ReplayPoint[]
  /** Scroll fraction over time (y = 0..1 of the scrollable height). */
  scroll: ReplayPoint[]
  scenes: ReplayScene[]
  markers: ReplayMarker[]
  /** True when real cursor samples were captured (false = pre-phase-2 visit). */
  hasCursor: boolean
}

/** What the recipient welcome page resolves a token into. */
export interface ResolvedShare {
  share: Share
  /** Present when the link was a per-recipient invite token. */
  recipient?: { id: string; email: string; name?: string | null } | null
}

export type AnalyticsRange = '7d' | '30d' | 'all'
export type FollowUpStatus = 'hot' | 'engaged' | 'stalled' | 'none'

/** One distinct viewer of a share, keyed by recipient (invite) or session (public). */
export interface ViewerSummary {
  /** recipient_id || session_id — also the `viewer` query param in Analytics. */
  key: string
  name: string | null
  email: string | null
  /** Known identity: an invite recipient, or a gate-captured email/name. */
  identified: boolean
  firstOpenAt: string | null
  lastSeenAt: string | null
  visits: number
  totalWatchMs: number
  /** The item this viewer spent the most time on. */
  topItem: { id: string | null; title: string } | null
  completed: boolean
  /** A first-open alert was sent for this viewer. */
  alertSent: boolean
  /** Share is gated but this viewer has no captured email (forwarded/legacy). */
  gateSkipped: boolean
  /** Engagement score 0..100 (best visit + return bonus). */
  score: number
}

/** One visit — a viewer's events split on >30 min inactivity gaps. */
export interface ShareVisit {
  index: number
  startedAt: string
  endedAt: string
  durationMs: number
  /** Distinct item titles viewed, in first-seen order. */
  itemsViewed: string[]
  topics: string[]
  /** Chronological raw events (timeline building blocks). */
  events: ShareEvent[]
  score: number
  completed: boolean
}

/** Per-item attention rollup for the "Content by attention" ranking. */
export interface ItemAttention {
  /** null = legacy pseudo-item bucketed by step_index. */
  itemId: string | null
  /** Set on legacy buckets so the UI can label them "Step N". */
  stepIndex?: number | null
  title: string
  topic: string | null
  kind: string | null
  thumbnailUrl: string | null
  watchMs: number
  avgWatchMs: number
  viewersSeen: number
  /** 0..100 of the share's viewers that saw this item. */
  pctSeen: number
  /** watchMs / max(watchMs) — drives the cold→hot bar. */
  heat: number
}

export interface FunnelStage {
  /** Caps get i18n labels in the UI; middle stages carry data labels (topic/item). */
  kind: 'opened' | 'stage' | 'completed'
  label: string
  viewers: number
  /** 0..100 of viewers that reached this stage. */
  pct: number
}

/** Full drill-in rollup for one share (Analytics share-detail view). */
export interface ShareDetail {
  share: Share
  viewers: ViewerSummary[]
  identifiedCount: number
  anonCount: number
  visitsCount: number
  /** Visits in the last 7 days vs the 7 before, in %. 0 when no prior data. */
  visitsDeltaPct: number
  avgVisitMs: number
  completionPct: number
  attention: ItemAttention[]
  funnel: FunnelStage[]
  /** Per-viewer visit breakdown (keyed by ViewerSummary.key) for the session view. */
  visitsByViewer: Record<string, ShareVisit[]>
}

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
  /** Avatar-stack data: identified viewers (name/email), plus the anon count. */
  namedViewers: { key: string; name: string | null; email: string | null }[]
  anonViewers: number
  firstOpenAt: string | null
  /** Who opened first (name or email), when known. */
  firstOpenBy: string | null
  visitsCount: number
  notifyOnFirstOpen: boolean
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
  uniqueViewers: number
  identifiedViewers: number
  anonViewers: number
  /** Viewers whose first open falls inside the range. */
  firstOpens: number
  firstOpensDelta: number
  /** First-open alerts recorded in the range. */
  alertsSent: number
  avgVisitMs: number
  avgVisitDeltaMs: number
}

export interface ShareAnalytics {
  kpis: ShareKpis
  rows: ShareAnalyticsRow[]
}
