// Type-only import — both files import each other's types (never values), so
// nothing survives to the runtime module graph.
import type { BoothButton, HubBrand, HubPage } from '@/lib/studio/hub-types'

export type ContentType = 'video' | 'image' | 'pdf' | 'slides' | 'embed'

export interface Video {
  id: string
  title: string
  url: string
  content_type?: ContentType
  loop?: boolean
}

export interface Topic {
  id: string
  name: string
  videos: Video[]
}

export interface DemoEvent {
  id: string
  name: string
  topics: Topic[]
  /** When true, this event is authored for offline/USB playback (local file paths
   *  instead of hosted URLs). Persisted per-event in the config. Defaults to online. */
  offline?: boolean
  /** What the stack is authored for: an in-person 'event' (Booth Mode) or external
   *  'share'. Drives copy/affordances; defaults to 'event' when unset. */
  purpose?: 'event' | 'share'
}

/** A booth hub flattened for offline playback (USB bundle / config.json):
 *  the landing (brand + page overrides + buttons) plus every referenced
 *  stack's topics, resolved at bundle time. */
export interface OfflineBoothConfig {
  name: string
  brand: HubBrand
  page: HubPage
  buttons: BoothButton[]
  stacks: Record<string, { name: string; topics: Topic[] }>
}

export interface AppConfig {
  events: DemoEvent[]
  activeEventId: string
  /** Present when a booth hub was bundled — /hub renders the full booth
   *  experience offline from this instead of the plain events player. */
  booth?: OfflineBoothConfig
}

export type ToolType = 'pen' | 'line' | 'arrow' | 'circle' | 'rect' | 'text' | 'eraser'

export interface Point {
  x: number
  y: number
}

export interface Shape {
  type: ToolType
  color: string
  strokeWidth: number
  points?: Point[]
  start?: Point
  end?: Point
  text?: string
}
