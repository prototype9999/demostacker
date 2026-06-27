// Demo Studio data model. Mirrors the `demos` / `demo_steps` tables.

export type DemoStatus = 'draft' | 'published'

/**
 * The capture style chosen on the New Demo page. Selects which editor surface
 * a demo opens into.
 *   - `standard` — screenshots → clickable step walkthrough (the original path)
 *   - `video`    — Video Mix: clips + still frames with timeline callouts
 *   - `replica`  — Replica Mode: self-contained HTML clones captured via the extension
 *   - `live`     — Live Capture: one entry document + recorded network log, replayed
 *                  so the app's own JS runs (interactive sandbox; e.g. MicroStrategy)
 */
export type DemoType = 'standard' | 'video' | 'replica' | 'live'

/** A callout card attached to an on-screen element. */
export interface ElementCard {
  title?: string
  body?: string
  /** Render a "Next" button inside the card that advances the step. */
  showNext?: boolean
  /**
   * Manual placement override, normalized 0..1 relative to the screenshot.
   * When `x`/`y` are set the card is anchored by its top-left corner here
   * instead of being auto-positioned beside its beacon.
   */
  x?: number
  y?: number
  /** Manual card width as a fraction (0..1) of the screenshot width. */
  w?: number
}

/**
 * An on-screen element placed on a step's screenshot. All geometry is normalized
 * to the 0..1 range relative to the image so it renders at any display size.
 *
 * `type` selects the element behaviour. Region types (hotspot / tooltip) anchor
 * to the x/y/w/h area; modal types (mediaModal / textModal / leadForm) render as
 * centered overlays. `'beacon'` is the legacy value for `'hotspot'`.
 */
interface ElementBase {
  id: string
  x: number // 0..1, left
  y: number // 0..1, top
  w: number // 0..1, width
  h: number // 0..1, height
  card?: ElementCard
  /** Clicking the element advances to the next step. */
  clickAdvance?: boolean
}

export type ElementType = 'hotspot' | 'tooltip' | 'mediaModal' | 'textModal' | 'leadForm'

/** Media payload for a media modal. */
export interface ElementMedia {
  kind: 'image' | 'video'
  url?: string
  /** Object-fit cover scale as a percentage (0..100+). Defaults to 100. */
  fill?: number
}

/** Title / body / button copy for the modal element types. */
export interface ElementModal {
  title?: string
  body?: string
  button?: string
}

export interface StepElement extends ElementBase {
  /** `'beacon'` is accepted for backwards-compatibility and means `'hotspot'`. */
  type: ElementType | 'beacon'
  label?: string // short pill label shown on the beacon
  /** Accent colour for the highlight/beacon (hex). Defaults to brand orange. */
  color?: string
  /** Beacon dot treatment. Defaults to 'pulse'. */
  beaconStyle?: 'pulse' | 'solid' | 'outline'
  /** Media payload (mediaModal). */
  media?: ElementMedia
  /** Title / body / button copy (mediaModal, textModal). */
  modal?: ElementModal
}

/** @deprecated use StepElement. Kept so older imports compile. */
export type BeaconElement = StepElement
/** @deprecated use StepElement / BeaconElement. Kept so older imports compile. */
export type Hotspot = StepElement

/** Normalize the legacy `'beacon'` value to `'hotspot'`. */
export function elementKind(el: StepElement): ElementType {
  return el.type === 'beacon' ? 'hotspot' : el.type
}

/** Region types anchor to x/y/w/h; modal types render centered. */
export function isRegionElement(el: StepElement): boolean {
  const k = elementKind(el)
  return k === 'hotspot' || k === 'tooltip'
}

/** A named, editor-only grouping of steps ("Chapter 1"). */
export interface SectionMeta {
  id: string
  name: string
}

/** Background and layout shared by the Intro (welcome) and Outro (exit) pages. */
export type PageLayout = 'split' | 'stacked' | 'centered' | 'split-right'

/** Default page background (navy) when none is chosen. */
export const DEFAULT_PAGE_BG = '#14213D'

/** An optional welcome card shown before the first step in the player. */
export interface IntroCard {
  enabled: boolean
  eyebrow?: string
  title?: string
  body?: string
  layout?: PageLayout
  /** CSS color or gradient applied to the text panel / card. */
  background?: string
  /** Uploaded brand mark shown above the eyebrow. */
  logoUrl?: string
  /** Uploaded hero image shown in the visual panel. */
  imageUrl?: string
}

/** Call-to-action on the exit card: a URL or a link to another demo. */
export interface ExitCardCta {
  label?: string
  type?: 'url' | 'demo' | 'none'
  url?: string // when type === 'url'
  demoToken?: string // when type === 'demo' → links to /d/?token=<demoToken>
}

/** An optional closing card shown after the last step in the player. */
export interface ExitCard {
  enabled: boolean
  eyebrow?: string
  title?: string
  body?: string
  cta?: ExitCardCta
  layout?: PageLayout
  background?: string
  logoUrl?: string
  imageUrl?: string
}

/** Per-demo guided-tour setting (surfaces sections as navigable chapters). */
export interface TourConfig {
  enabled: boolean
}

/** Per-step zoom configuration. When `region` is set it defines the exact
 *  rectangle the player zooms into; otherwise the legacy `scale`/first-element
 *  focus is used. */
export interface StepZoom {
  enabled: boolean
  /** Extra fraction of the focus rect added as margin (default ~0.4). Legacy. */
  pad?: number
  /** Optional cap on the zoom scale (default ~2.5). Legacy. */
  scale?: number
  /** Normalized (0..1) zoom-area rectangle. Invariant: `w == h` so it matches
   *  the player's uniform-scale visible window. Supersedes `scale` when present. */
  region?: ZoomRegion
}

export interface ZoomRegion {
  x: number
  y: number
  w: number
  h: number
}

/** Centered 2× zoom box used when zoom is first enabled. */
export function defaultZoomRegion(): ZoomRegion {
  return { x: 0.25, y: 0.25, w: 0.5, h: 0.5 }
}

/** Magnification implied by a zoom region (clamped to a sane range). */
export function zoomScaleFromRegion(r: ZoomRegion): number {
  const s = 1 / (r.w || 0.5)
  return Math.min(3, Math.max(1.1, s))
}

/** Whether a Video Mix step plays as a moving clip or a frozen still frame. */
export type MediaKind = 'clip' | 'still'

/** Clip trim / speed / audio metadata for a Video Mix `clip` step. Times in seconds. */
export interface ClipMeta {
  /** Source video URL (a trimmed range of it is shown for this step). */
  src?: string
  in?: number // trim start
  out?: number // trim end
  /** Playback speed multiplier applied to the trimmed range. Defaults to 1. */
  speed?: number
  muted?: boolean
  /** For `still` steps: how long the frozen frame is held, in seconds. */
  hold?: number
}

/** A time-bound annotation layered over a Video Mix clip. */
export interface VideoCallout {
  id: string
  kind: 'bubble' | 'arrow' | 'highlight'
  title?: string
  body?: string
  at: number // seconds from clip start
  duration: number // seconds visible
  color?: string
  transition?: 'crossfade' | 'cut' | 'slide'
}

export interface DemoStep {
  id: string
  position: number
  image_url: string
  image_width?: number
  image_height?: number
  title?: string
  caption?: string
  /** On-screen elements (JSONB column is still named `hotspots`). */
  hotspots: StepElement[]
  /** Editor-only section grouping. */
  section_id?: string
  zoom?: StepZoom
  ai_meta?: Record<string, unknown> | null
  /** Video Mix: clip vs still. Ignored by Standard demos. Defaults to 'still'. */
  media_kind?: MediaKind
  /** Video Mix: clip trim / speed / hold metadata. */
  clip?: ClipMeta | null
  /** Video Mix: time-bound callouts layered over the clip. */
  callouts?: VideoCallout[]
}

/** A Personalize variable: one value swapped once, reused across replica screens. */
export interface ReplicaVariable {
  id: string
  name: string
  kind: 'text' | 'image'
  value: string
  /** How many elements across all screens are bound to it (display only). */
  places?: number
}

/** A captured Replica Mode screen (one self-contained HTML page). */
export interface ReplicaScreen {
  id: string
  demo_id: string
  label: string
  /** Inline HTML (legacy / small captures). Empty when the HTML lives in Storage. */
  html: string
  /** Public Storage URL of the captured HTML, when stored as an object. */
  html_url?: string | null
  position: number
  base_url?: string | null
  captured_at: string
  /** Content/guide/mask edits keyed by element selector. */
  edits?: Record<string, unknown>
}

/** A Live Capture: one entry document + a recorded network log (both in Storage),
 *  replayed by the viewer so the captured app's own JS runs against the recording. */
export interface LiveCapture {
  demo_id: string
  /** Public Storage URL of the gzipped entry HTML (scripts intact). */
  entry_url: string | null
  /** Public Storage URL of the gzipped network log (JSON array of responses). */
  log_url: string | null
  /** Original captured URL — runtime relative requests resolve against this. */
  base_url: string | null
  captured_at: string
}

/** One recorded network response in a live capture's log. */
export interface LiveLogEntry {
  method: string
  url: string
  status: number
  /** Content-Type of the response. */
  ct: string
  /** Response body: raw text, or base64 when `enc === 'b64'` (binary). */
  body: string
  enc: 'text' | 'b64'
}

/** Per-demo Replica link map (click → target screen) + Personalize variables. */
export interface ReplicaLinkmap {
  demo_id: string
  /** `{ screenId: { selector: targetScreenId } }` */
  map: Record<string, Record<string, string>>
  variables: ReplicaVariable[]
}

export interface Demo {
  id: string
  user_id: string
  title: string
  description?: string | null
  /** Capture style — selects the editor surface. Defaults to 'standard'. */
  demo_type: DemoType
  status: DemoStatus
  share_token: string
  /** Editor-only section list (order + names). The player ignores grouping. */
  sections: SectionMeta[]
  /** Optional welcome card shown before the first step. */
  intro?: IntroCard | null
  /** Optional closing card shown after the last step. */
  outro?: ExitCard | null
  /** Optional guided tour (chapter navigator over sections). */
  tour?: TourConfig | null
  created_at: string
  updated_at: string
}

export interface DemoWithSteps extends Demo {
  steps: DemoStep[]
}

/** A demo plus a cover thumbnail + step count, for the gallery list. */
export interface DemoListItem extends Demo {
  cover?: string
  stepCount: number
}

/** A screenshot captured/extracted client-side, before it is uploaded. */
export interface DraftFrame {
  id: string
  blob: Blob
  objectUrl: string
  width: number
  height: number
  /** Source timestamp in seconds when extracted from a recording, if any. */
  timestamp?: number
}
