// Demo Studio data model. Mirrors the `demos` / `demo_steps` tables.

export type DemoStatus = 'draft' | 'published'

/**
 * A highlight region on a step's screenshot. All geometry is normalized to the
 * 0..1 range relative to the image so it renders correctly at any display size.
 */
export interface Hotspot {
  id: string
  x: number // 0..1, left
  y: number // 0..1, top
  w: number // 0..1, width
  h: number // 0..1, height
  label?: string // short pill label shown on the hotspot
  tooltip?: string // longer text shown on hover/click
}

export interface DemoStep {
  id: string
  position: number
  image_url: string
  image_width?: number
  image_height?: number
  title?: string
  caption?: string
  hotspots: Hotspot[]
  ai_meta?: Record<string, unknown> | null
}

export interface Demo {
  id: string
  user_id: string
  title: string
  description?: string | null
  status: DemoStatus
  share_token: string
  created_at: string
  updated_at: string
}

export interface DemoWithSteps extends Demo {
  steps: DemoStep[]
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
