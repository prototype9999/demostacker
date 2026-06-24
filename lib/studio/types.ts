// Demo Studio data model. Mirrors the `demos` / `demo_steps` tables.

export type DemoStatus = 'draft' | 'published'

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
 * Modeled as a discriminated union on `type`. Only `beacon` ships today; future
 * variants (label / modal / media / leadform) extend ElementBase with their own
 * `type` and the renderer/inspector switch on it.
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

export interface BeaconElement extends ElementBase {
  type: 'beacon'
  label?: string // short pill label shown on the beacon
  /** Accent colour for the beacon outline/fill (hex). Defaults to brand orange. */
  color?: string
  /** Visual treatment of the beacon. Defaults to 'pulse'. */
  beaconStyle?: 'pulse' | 'ring' | 'marker'
}

export type StepElement = BeaconElement
export type ElementType = StepElement['type']

/** @deprecated use BeaconElement / StepElement. Kept so older imports compile. */
export type Hotspot = BeaconElement

/** A named, editor-only grouping of steps ("Chapter 1"). */
export interface SectionMeta {
  id: string
  name: string
}

/** An optional welcome card shown before the first step in the player. */
export interface IntroCard {
  enabled: boolean
  title?: string
  body?: string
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
  title?: string
  body?: string
  cta?: ExitCardCta
}

/** Per-demo guided-tour setting (surfaces sections as navigable chapters). */
export interface TourConfig {
  enabled: boolean
}

/** Per-step auto-zoom configuration (player focuses the primary element). */
export interface StepZoom {
  enabled: boolean
  /** Extra fraction of the focus rect added as margin (default ~0.4). */
  pad?: number
  /** Optional cap on the zoom scale (default ~2.5). */
  scale?: number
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
}

export interface Demo {
  id: string
  user_id: string
  title: string
  description?: string | null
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
