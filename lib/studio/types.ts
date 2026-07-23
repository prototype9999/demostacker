// Demo Studio data model. Mirrors the `demos` / `demo_steps` tables.

export type DemoStatus = 'draft' | 'published'

/**
 * The capture style chosen on the New Demo page. Selects which editor surface
 * a demo opens into.
 *   - `standard` — screenshots → clickable step walkthrough (the original path)
 *   - `video`    — Video Mix: clips + still frames with timeline callouts
 *   - `replica`  — Clone Mode: screenshots connected by clickable hotspots (free-roam prototype)
 *   - `sandbox`  — Sandbox Mode (beta): live, editable self-contained HTML clone of a
 *                  captured page. Additive; capture/editor/player surfaces are a follow-up.
 */
export type DemoType = 'standard' | 'video' | 'replica' | 'sandbox'

/** What a configurable CTA button does when clicked in the player. */
export type CtaAction = 'continue' | 'next' | 'chapter' | 'url'

/**
 * Configurable call-to-action for modal buttons and card "Next" buttons.
 * Everything is optional — an absent config keeps today's look, and an absent
 * `action` resolves via {@link resolveCtaAction} (continue on clip steps so
 * the button never skips the rest of the footage, next otherwise).
 */
export interface CtaConfig {
  label?: string
  action?: CtaAction
  /** action === 'url': opened in a new tab (http/https only). */
  url?: string
  /** action === 'chapter': jump to the first step of this section. */
  sectionId?: string
  /** Font size px (12–20). Absent = 14. */
  size?: number
  /** Absent = bold (matches the buttons' historical weight). */
  bold?: boolean
  /** Text colour hex; absent keeps the button's built-in colour. */
  color?: string
  /** Background hex; absent keeps the button's built-in background. */
  background?: string
}

/** Resolve a CTA's effective action for the hosting step kind. */
export function resolveCtaAction(cta: CtaConfig | undefined, isClip: boolean): CtaAction {
  return cta?.action ?? (isClip ? 'continue' : 'next')
}

/**
 * Card placement around its element: side × alignment along that side, or
 * `'auto'` to pick the side with the most free space (the historical default).
 */
export type CardPlacement =
  | 'auto'
  | 'top-start' | 'top' | 'top-end'
  | 'right-start' | 'right' | 'right-end'
  | 'bottom-start' | 'bottom' | 'bottom-end'
  | 'left-start' | 'left' | 'left-end'

/** Callout-card text size. 'small' is the app's historical 14/12px look. */
export type CardTextSize = 'small' | 'medium' | 'large'

/** Whole-element text formatting for inline-edited demo text (callout cards,
 *  modals, intro/outro pages). Mirrors the hub editor's whole-slot flags;
 *  absent = today's look, so legacy demos render pixel-identically. */
export interface TextFormat {
  bold?: boolean
  italic?: boolean
  underline?: boolean
  /** Font-size steps in ±8% increments of the surface's base size, clamped [-6, +6]. */
  sizeDelta?: number
  align?: 'left' | 'center' | 'right'
}

/** A callout card attached to an on-screen element. */
export interface ElementCard {
  title?: string
  body?: string
  titleFmt?: TextFormat
  bodyFmt?: TextFormat
  /** Render a "Next" button inside the card that advances the step. */
  showNext?: boolean
  /**
   * Manual placement override, normalized 0..1 relative to the screenshot.
   * When `x`/`y` are set the card is anchored by its top-left corner here
   * instead of being auto-positioned beside its beacon. Takes precedence
   * over `placement`.
   */
  x?: number
  y?: number
  /** Manual card width as a fraction (0..1) of the screenshot width. */
  w?: number
  /** Where the card sits relative to its element. Absent means `'auto'`. */
  placement?: CardPlacement
  /**
   * Title/body text size. Absent = 'medium' — intentionally one step larger
   * than the app's historical look; 'small' is the pre-feature size.
   */
  textSize?: CardTextSize
  /** Hide the tail/beak pointing from the card at its beacon dot. */
  hidePointer?: boolean
  /** Show the "current/total" step counter inside the card. */
  stepNumber?: boolean
  /** Show a back arrow inside the card that returns to the previous step. */
  backArrow?: boolean
  /** Player only: collapse the card until the dot, region or card is hovered. */
  hideOnMouseOut?: boolean
  /** Behaviour + styling of the card's "Next" button (with `showNext`). */
  cta?: CtaConfig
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
  /** Clone Mode: clicking the element jumps to this step id (free-roam navigation).
   *  Takes precedence over `clickAdvance` in the free-roam player. */
  target?: string
  /** Video Mix: when the step is a clip, only show this element while the clip
   *  playhead is within [at, at+duration] (seconds, relative to the trimmed clip).
   *  Absent → the element shows for the whole step. */
  at?: number
  duration?: number
}

export type ElementType = 'hotspot' | 'arrow' | 'tooltip' | 'mediaModal' | 'textModal' | 'leadForm'

/** Arrows: which bbox corner the arrowHEAD points into (tail = opposite). */
export type ArrowDir = 'nw' | 'ne' | 'sw' | 'se'

/** Arrows: visual treatment. 'draw' animates the arrow drawing itself in. */
export type ArrowLook = 'solid' | 'pulse' | 'hollow' | 'draw'

/** Media payload for a media modal. */
export interface ElementMedia {
  kind: 'image' | 'video'
  url?: string
  /** Object-fit cover scale as a percentage (0..100+). Defaults to 100.
   *  Applies on top of `fit` (images only). */
  fill?: number
  /** How the media fills its frame. Absent = 'cover' (the historical look). */
  fit?: 'cover' | 'contain'
}

/** Title / body / button copy for the modal element types. */
export interface ElementModal {
  title?: string
  body?: string
  titleFmt?: TextFormat
  bodyFmt?: TextFormat
  /** Legacy button label; `cta.label` wins when set. */
  button?: string
  /** Behaviour + styling of the modal's button. */
  cta?: CtaConfig
}

export interface StepElement extends ElementBase {
  /** `'beacon'` is accepted for backwards-compatibility and means `'hotspot'`. */
  type: ElementType | 'beacon'
  label?: string // short pill label shown on the beacon
  /** Accent colour for the highlight/beacon (hex). Defaults to brand orange. */
  color?: string
  /** Beacon dot treatment. Defaults to 'pulse'. */
  beaconStyle?: 'pulse' | 'solid' | 'outline'
  /** Region elements (hotspot/tooltip): highlight the drawn region with
   *  corner brackets. Read as `spotlight ?? true` — absent means ON (legacy
   *  demos keep their region emphasis). */
  spotlight?: boolean
  /** Region elements: dim the rest of the screen around the region.
   *  Read as `backdrop === true` — absent means OFF. */
  backdrop?: boolean
  /** Region elements on clip steps: pause playback while the element is
   *  visible, until a click dismisses it (region click resumes; the card
   *  button runs its CTA). Absent = OFF, so pre-existing demos keep playing
   *  through their elements. New elements drawn on a clip default to true. */
  pauseClip?: boolean
  /** Arrows: which bbox corner the head points into. Absent = 'se'. */
  arrowDir?: ArrowDir
  /** Arrows: shaft treatment. Absent = 'straight'. */
  arrowStyle?: 'straight' | 'curved'
  /** Arrows: look/animation. Absent = 'solid' (filled head, no animation). */
  arrowLook?: ArrowLook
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
  return k === 'hotspot' || k === 'tooltip' || k === 'arrow'
}

/** Video Mix timing: on a clip, an element with `at`/`duration` is only visible
 *  while the clip playhead (`clipT`, seconds from trim-in) is inside its window.
 *  Untimed elements — and every element on a still step — are always visible. */
export function elementVisibleAt(el: StepElement, clipT: number, isClip: boolean): boolean {
  if (!isClip || (el.at == null && el.duration == null)) return true
  const s = el.at ?? 0
  return clipT >= s && clipT <= s + (el.duration ?? Infinity)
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
  titleFmt?: TextFormat
  bodyFmt?: TextFormat
  /** Formatting for the start button's label. */
  buttonFmt?: TextFormat
  layout?: PageLayout
  /** CSS color or gradient applied to the text panel / card. */
  background?: string
  /** Uploaded brand mark shown above the eyebrow. */
  logoUrl?: string
  /** Uploaded hero image shown in the visual panel. */
  imageUrl?: string
  /** Uploaded or Library hero video; wins over `imageUrl` (editor clears the other on set). */
  videoUrl?: string
  /** Text alignment for the text panel. Defaults to left (center layout: center). */
  align?: 'left' | 'center' | 'right' | 'justify'
  /** Card size in px, set by dragging the corners in the editor (default 760×auto). */
  cardW?: number
  cardH?: number
  /** Text panel share for split/stacked layouts (0.3–0.7). */
  textShare?: number
  /** Label for the primary "start" button; falls back to the localized default. */
  buttonLabel?: string
}

/** Call-to-action on the exit card: a URL or a link to another demo. */
export interface ExitCardCta {
  label?: string
  labelFmt?: TextFormat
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
  titleFmt?: TextFormat
  bodyFmt?: TextFormat
  cta?: ExitCardCta
  layout?: PageLayout
  background?: string
  logoUrl?: string
  imageUrl?: string
  /** Uploaded or Library hero video; wins over `imageUrl` (editor clears the other on set). */
  videoUrl?: string
  /** Text alignment for the text panel. Defaults to left (center layout: center). */
  align?: 'left' | 'center' | 'right' | 'justify'
  /** Card size in px, set by dragging the corners in the editor (default 760×auto). */
  cardW?: number
  cardH?: number
  /** Text panel share for split/stacked layouts (0.3–0.7). */
  textShare?: number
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

/** A sub-range of a clip step with its own playback treatment (Screen-Studio-
 *  style "part"). Segments are sorted and non-overlapping; a gap between two
 *  segments is deleted material that playback seeks over. Invariants (kept by
 *  every op in `clip-ops.ts`): each segment is at least `MIN_CLIP_LEN` long,
 *  boundaries are rounded to 0.1s, `segments[0].start === clip.in` and
 *  `segments[last].end === clip.out`. */
export interface ClipSegment {
  id: string
  /** Range in ABSOLUTE SOURCE SECONDS (same domain as `clip.in`/`clip.out`). */
  start: number
  end: number
  /** Playback speed for this window; falls back to `clip.speed ?? 1`. */
  speed?: number
  /** Per-segment zoom region (normalized, square). Present ⇒ zoom on for this
   *  window, overriding `step.zoom` while the playhead is inside. */
  zoom?: ZoomRegion
}

/** Clip trim / speed / audio metadata for a Video Mix `clip` step. Times in seconds. */
export interface ClipMeta {
  /** Source video URL (a trimmed range of it is shown for this step). */
  src?: string
  in?: number // trim start
  out?: number // trim end
  /** Playback speed multiplier applied to the trimmed range. Defaults to 1.
   *  Per-segment `speed` overrides this within a segment's window. */
  speed?: number
  muted?: boolean
  /** For `still` steps: how long the frozen frame is held, in seconds.
   *  For `clip` steps: post-roll — how long to wait after the clip's end
   *  before auto-advancing (unset ⇒ advance immediately). */
  hold?: number
  /** Per-step autoplay override; `undefined` inherits the demo-level setting.
   *  Also used by Standard image steps (they hold a src-less ClipMeta). */
  autoplay?: boolean
  /** Sub-clip parts with per-part speed/zoom. Absent/empty ⇒ the clip is one
   *  implicit segment `[in, out]` (legacy shape; edits that reduce to it write
   *  the clip WITHOUT this key so old demos never change shape incidentally). */
  segments?: ClipSegment[]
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

/** Demo-wide default look & feel, edited in Demo settings → Style.
 *  Every field is optional; absent values fall back to the app's historical
 *  literals, so legacy demos render pixel-identically. */
export interface DemoStyle {
  /** Default accent for elements (beacons/highlights/tooltips/modals) and the
   *  player chrome (progress dots, Next, intro/exit CTAs, tour badges). */
  color?: string
  /** Default beacon dot treatment for region elements. */
  beaconStyle?: 'pulse' | 'solid' | 'outline'
  /** Callout-card / text-modal card background (default navy #14213D). */
  cardBg?: string
  /** Default CTA button base; per-button CtaConfig still wins. */
  buttonBg?: string
  buttonText?: string
  /** Player stage chrome. Absent = 'none'. */
  frame?: 'none' | 'browser'
  /** Tint for the player surround (/d, /s and the player root). */
  shareBg?: string
  /** Bottom step navigation: classic Prev/dots/Next buttons, or a slim
   *  segmented progress bar with live clip fill. Absent = 'buttons'. */
  playerNav?: 'buttons' | 'progress'
  /** Personal theme these colors were applied from — a soft pointer used for
   *  the "Current" badge; the colors themselves are snapshotted above. */
  themeId?: string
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
  /** Free-form labels, editable in the Demo settings dialog. */
  tags?: string[]
  /** Player auto-advances clips/stills. `undefined` (pre-migration rows) means true. */
  autoplay?: boolean
  /** Demo-wide default look for elements + player chrome. Elements without their
   *  own `color`/`beaconStyle` inherit these; absent means the brand defaults. */
  style?: DemoStyle | null
  /** Video Mix: uploaded source recordings. Steps reference these by URL. */
  assets?: DemoAsset[]
  created_at: string
  updated_at: string
}

export interface DemoWithSteps extends Demo {
  steps: DemoStep[]
}

/**
 * A source video uploaded into a Video Mix demo. Steps are clips that reference an
 * asset by URL (`DemoStep.clip.src`); the asset list lets a demo hold several
 * source recordings and survive a reload before any steps are cut from them.
 */
export interface DemoAsset {
  id: string
  url: string
  name?: string
  /** Duration in seconds, probed on upload. */
  duration?: number
  width?: number
  height?: number
  createdAt?: string
}

/** A demo plus a cover thumbnail + step count, for the gallery list. */
export interface DemoListItem extends Demo {
  cover?: string
  stepCount: number
}

/** The broad media families the personal Library groups assets into. */
export type AssetKind = 'video' | 'image' | 'slides' | 'pdf'

/**
 * A file the user uploaded into their personal Library (videos, images, slide
 * decks, PDFs) to reuse across demos. Stored in the public `media` bucket under
 * `<userId>/library/<id>.<ext>`; the row keeps the metadata.
 */
export interface LibraryAsset {
  id: string
  user_id: string
  name: string
  kind: AssetKind
  /** Public media-bucket URL. */
  url: string
  mime?: string | null
  /** Byte size, for the "84 MB" metadata line. */
  size_bytes?: number | null
  /** Pixel dimensions — images and videos, where cheaply probed. */
  width?: number | null
  height?: number | null
  /** Video length in seconds. */
  duration?: number | null
  /** Free-form labels, user-editable and searchable alongside name/description. */
  tags: string[]
  /** Optional user-written blurb, searchable in the Library. */
  description?: string | null
  /** Public URL of the auto-captured JPEG cover (videos, best-effort). */
  thumb_url?: string | null
  created_at: string
  updated_at: string
}

/**
 * The image that represents a Library asset anywhere it is shown as a card or
 * row (Library grid, shared-asset tiles, content pickers, hub items): images
 * are their own cover, videos use the auto-captured JPEG. Slides/PDFs have no
 * cover and resolve to null — callers fall back to a kind icon/pattern.
 */
export function assetCoverUrl(asset: Pick<LibraryAsset, 'kind' | 'url' | 'thumb_url'>): string | null {
  return asset.kind === 'image' ? asset.url : asset.thumb_url ?? null
}

/**
 * Classify an upload into a Library {@link AssetKind} from its MIME type, falling
 * back to the filename extension. Slide decks (pptx/key/odp) have no single MIME,
 * so the extension is the reliable signal.
 */
export function kindFromFile(file: { name: string; type?: string }): AssetKind {
  const mime = (file.type || '').toLowerCase()
  const ext = (file.name.split('.').pop() || '').toLowerCase()
  if (mime === 'application/pdf' || ext === 'pdf') return 'pdf'
  if (['pptx', 'ppt', 'key', 'odp'].includes(ext) || mime.includes('presentation')) return 'slides'
  if (mime.startsWith('video/') || ['mp4', 'mov', 'webm', 'm4v'].includes(ext)) return 'video'
  if (mime.startsWith('image/') || ['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'avif'].includes(ext)) return 'image'
  // Unknown binaries land in "image" only if they truly look visual; otherwise treat as a generic doc → pdf bucket.
  return 'pdf'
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
  /** Explicit clip out point in source seconds (Video Mix range capture).
   *  Overrides the derived pairing with the next frame's timestamp. */
  outTimestamp?: number
}
