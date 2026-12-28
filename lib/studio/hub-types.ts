import type { DemoEvent, Video } from '@/lib/types'

// Data model for the Content Hub feature. Mirrors the `hubs` table
// (20260705000001_content_hubs.sql; 'booth' layout added by
// 20260831000001_booth_layout.sql). A hub packages content for buyers in one
// of three layouts — a guided 'stack', a branded 'collection' landing page, or
// a 'booth' (an event-kiosk landing whose buttons open referenced stacks, the
// ROI Calculator, or web links). Content/brand/page are JSONB documents,
// following the app's whole-blob autosave pattern (user_configs,
// shares.stack_snapshot).

export type HubLayout = 'stack' | 'collection' | 'booth'
export type HubStatus = 'draft' | 'live'
export type HubTemplate = 'eval' | 'event' | 'partner' | 'exec' | 'onboarding' | 'qa'
export type HubPaletteKey = 'demostacker' | 'indigo' | 'emerald' | 'rose' | 'amber' | 'custom'

/** A content item inside a hub. Extends the booth player's Video shape so a
 *  stack hub converts losslessly to a DemoEvent for /hub playback. */
export interface HubItem extends Video {
  /** Short blurb shown on collection cards. */
  description?: string
  /** Where the item came from (drives picker "Added" state + icons). */
  source?: 'demo' | 'library' | 'external' | 'upload'
  /** Set when source === 'demo' — the Studio demo embedded via its share URL. */
  demo_id?: string
  /** Set when source === 'library' — the library_assets row the item was added
   *  from. Stamped by the pickers so org-library reuse stats can identify
   *  assets without URL matching (legacy items are matched by URL). */
  library_asset_id?: string
  /** Display label like "3:12" or "8 pages" (from the picker; cosmetic). */
  meta?: string
  /** Optional thumbnail/cover for collection cards & player rails. */
  thumbnail_url?: string
}

/** One Q&A accordion entry ('qa' template). Question/answer text lives here
 *  (like HubItem.title/description); formatting flags land in
 *  page.overrides['qa.<id>.q' / '.a']. */
export interface HubQaEntry {
  id: string
  /** The question — the accordion row title. */
  q: string
  /** The answer body, shown when the row is expanded. */
  a: string
  /** Optional attached asset, rendered beside the answer; opens like any hub item. */
  item?: HubItem
  /** Answer panel's fraction of the split row (clamped 0.2–0.8; default 0.5).
   *  Editor-set via the divider drag; rides the JSONB content blob. */
  split?: number
}

/** Topics keep the `videos` key on purpose — DemoEvent compatibility. */
export interface HubTopic {
  id: string
  name: string
  videos: HubItem[]
  /** Q&A entries for the 'qa' template; dormant everywhere else. */
  qa?: HubQaEntry[]
}

// ─── Booth layout ─────────────────────────────────────────────────────────────

/** Where a booth landing button points. No 'this hub' target — a booth hub has
 *  no topics of its own; its stacks are referenced Stack hubs. */
export type BoothButtonTarget = 'hub' | 'roi' | 'url'

/** One landing CTA / nav entry on a booth hub. */
export interface BoothButton {
  id: string
  /** Owner-authored button text (data, like hub copy — not translated). */
  label: string
  target: BoothButtonTarget
  /** target 'hub' — the referenced Stack hub's id. */
  hub_id?: string
  /** target 'url' — external link, opened in a new tab (http/https only). */
  url?: string
}

/** Keep the landing CTA row and the booth nav pills sane. */
export const MAX_BOOTH_BUTTONS = 5

/** Cap for a booth button's owner-authored label. */
export const MAX_BOOTH_LABEL = 40

export interface HubContent {
  topics: HubTopic[]
  /** Section-level resource tiles rendered under the Q&A accordion ('qa'
   *  template; capped at MAX_QA_ASSETS). Hidden for viewers when empty.
   *  Rides the JSONB content blob like everything else — no migration. */
  qaAssets?: HubItem[]
  /** Booth layout — the landing buttons (stacks / ROI / web links). */
  buttons?: BoothButton[]
  /** Booth layout, SHARE SNAPSHOTS ONLY — frozen copies of the referenced
   *  Stack hubs, keyed by hub id. Written by buildBoothShareSnapshot so anon
   *  /s viewers can play the stacks; never persisted on the hub row itself
   *  (the editor and internal Booth View resolve stacks live). */
  stacks?: Record<string, HubSnapshot>
}

export interface HubBrand {
  palette?: HubPaletteKey
  /** Accent hex when palette === 'custom'. */
  custom_hex?: string
  logo_url?: string | null
  logo_name?: string | null
  /** How the logo image fills its mark: crop to fill (default) or letterbox to fit. */
  logo_fit?: 'cover' | 'contain'
  /** Logo mark size in px (default 30 on collections, 32 on stacks). */
  logo_size?: number
  /** Partner logo row ('partner' template) — rendered "logo + logo" above the
   *  hero headline. Falls back to logo_url when empty; capped at MAX_PARTNER_LOGOS. */
  logos?: { url: string; name?: string }[]
  /** Partner logo row size — applies to every logo in the row. Absent = 'md'
   *  (sm ×1.5 / md ×2 / lg ×4 of the base row heights). */
  logos_size?: 'sm' | 'md' | 'lg'
  /** Customer/brand display name on the buyer-facing pages (defaults to hub name). */
  brand_name?: string | null
  /** Typeface key from HUB_TYPEFACES (default 'plus-jakarta-sans'). */
  typeface?: string | null
  /** Collection page options (all default true / 'overlay'). */
  show_powered_by?: boolean
  show_stats?: boolean
  /** Show the copyright line in the footer. */
  show_footer?: boolean
  /** How collection content opens: an on-page popup (default) or a new browser tab. */
  content_open_mode?: 'overlay' | 'newtab'
  /** Show the "All" tab before topic tabs on collection pages (default true). */
  show_all_tab?: boolean
  /** Stack layout — which side the topic rail sits on (default 'left'). */
  stack_topics?: 'left' | 'right' | 'bottom'
  /** Stack items — 'split' keeps the separate current-topic card (default, and what
   *  pre-existing hubs render); 'nested' expands them under the active rail card.
   *  Bottom placement always splits. New hubs are seeded 'nested'. */
  stack_items?: 'nested' | 'split'
  /** Show the topic rail's progress bar (stack; default true, hidden in bottom placement). */
  show_progress?: boolean
  /** Autoplay videos in guided mode (stack; default true — Booth always autoplays). */
  autoplay?: boolean
}

/** Whole-element formatting for an inline-edited text slot. */
export interface HubTextOverride {
  text?: string
  bold?: boolean
  italic?: boolean
  underline?: boolean
  /** Font-size steps, clamped to [-6, +6]; applied as calc(1em * (1 + .08*d)). */
  sizeDelta?: number
  /** Block slots only — paragraph alignment (absent = the slot's CSS default). */
  align?: 'left' | 'center' | 'right'
  /** CTA slots and band buttons only — where the button points. */
  href?: string
  /** CTA slots and band buttons only — a built-in page action instead of a
   *  link: 'question-form' opens the ask-a-question popup. Mutually exclusive
   *  with href (the editor clears one when setting the other). */
  action?: 'question-form'
  /** Deletable slots only — hide the element from the page (restorable). */
  hidden?: boolean
}

export interface HubStat {
  value: string
  label: string
  /**
   * Band item kind: 'stat' (value + label metric; default, and what every
   * pre-existing saved hub has) or 'button' (CTA pill — `label` is the button
   * text, `value` unused, link stored in overrides['stat.<i>.label'].href).
   */
  kind?: 'stat' | 'button'
}

export interface HubPage {
  /** Keyed by slot id, e.g. 'hero.h1', 'closing.cta', 'item.<itemId>.title'. */
  overrides?: Record<string, HubTextOverride>
  /** Content band items (metrics/buttons); defaults come from the template copy. */
  stats?: HubStat[]
  /** Set on the starter sample hub so onboarding can recognise it without a schema change. */
  sampleKey?: string
}

export interface Hub {
  id: string
  user_id: string
  organization_id: string | null
  name: string
  layout: HubLayout
  booth_enabled: boolean
  status: HubStatus
  archived_at: string | null
  template: HubTemplate
  content: HubContent
  brand: HubBrand
  page: HubPage
  legacy_event_id: string | null
  created_at: string
  updated_at: string
}

/** The frozen, viewer-safe payload stored in shares.hub_snapshot. */
export type HubSnapshot = Pick<
  Hub,
  'name' | 'layout' | 'booth_enabled' | 'template' | 'content' | 'brand' | 'page'
>

export function toHubSnapshot(hub: Hub): HubSnapshot {
  return {
    name: hub.name,
    layout: hub.layout,
    booth_enabled: hub.booth_enabled,
    template: hub.template,
    content: hub.content,
    brand: hub.brand,
    page: hub.page,
  }
}

/**
 * Convert a hub to the booth player's DemoEvent shape. Imported hubs keep their
 * original event id so "Open booth" updates the legacy event in place; hubs
 * born in Content Hub get a stable derived id.
 */
export function toDemoEvent(hub: Hub): DemoEvent {
  return {
    id: hub.legacy_event_id ?? `hub-${hub.id.slice(0, 8)}`,
    name: hub.name,
    topics: (hub.content?.topics ?? []).map((t) => ({
      id: t.id,
      name: t.name,
      videos: (t.videos ?? []).map((v) => ({
        id: v.id,
        title: v.title,
        url: v.url,
        content_type: v.content_type,
        loop: v.loop,
      })),
    })),
  }
}

/**
 * Convert a frozen stack snapshot to the booth player's DemoEvent shape —
 * toDemoEvent's sibling for booth share links, where referenced stacks arrive
 * as HubSnapshots embedded in the booth snapshot (content.stacks) instead of
 * live hub rows.
 */
export function snapshotToDemoEvent(hubId: string, snap: HubSnapshot): DemoEvent {
  return {
    id: `hub-${hubId.slice(0, 8)}`,
    name: snap.name,
    topics: (snap.content?.topics ?? []).map((t) => ({
      id: t.id,
      name: t.name,
      videos: (t.videos ?? []).map((v) => ({
        id: v.id,
        title: v.title,
        url: v.url,
        content_type: v.content_type,
        loop: v.loop,
      })),
    })),
  }
}

export function flattenItems(content: HubContent | null | undefined): HubItem[] {
  return (content?.topics ?? []).flatMap((t) => t.videos ?? [])
}

/**
 * Topics that surface on buyer-facing collection pages: only nonempty ones.
 * The editor shows every topic (so creators can fill empty ones); share and
 * preview hide empties so a half-built hub never shows a dead tab.
 */
export function visibleTopics(content: HubContent | null | undefined): HubTopic[] {
  return (content?.topics ?? []).filter((t) => (t.videos ?? []).length > 0)
}

/** Topics that render on the Q&A page — same policy as visibleTopics: the
 *  editor shows every topic, viewers only ones with at least one entry. */
export function visibleQaTopics(content: HubContent | null | undefined): HubTopic[] {
  return (content?.topics ?? []).filter((t) => (t.qa ?? []).length > 0)
}

/** Assets attached to Q&A answers — part of the share-completion denominator. */
export function flattenQaItems(content: HubContent | null | undefined): HubItem[] {
  return (content?.topics ?? []).flatMap((t) => (t.qa ?? []).flatMap((e) => (e.item ? [e.item] : [])))
}

/** Section-level resources under the Q&A accordion — also counted toward completion. */
export function flattenQaAssets(content: HubContent | null | undefined): HubItem[] {
  return content?.qaAssets ?? []
}

export function hubItemCount(hub: Pick<Hub, 'content'>): number {
  return flattenItems(hub.content).length
}

/** Items that point at an external URL (links) — the list rows' "links" count. */
export function hubLinkCount(hub: Pick<Hub, 'content'>): number {
  return flattenItems(hub.content).filter(
    (v) => v.content_type === 'embed' || v.source === 'external' || v.source === 'demo',
  ).length
}
