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
  loop_video_url: string
  topics: Topic[]
  /** When true, this event is authored for offline/USB playback (local file paths
   *  instead of hosted URLs). Persisted per-event in the config. Defaults to online. */
  offline?: boolean
  /** What the stack is authored for: an in-person 'event' (Booth Mode) or external
   *  'share'. Drives copy/affordances; defaults to 'event' when unset. */
  purpose?: 'event' | 'share'
}

export interface AppConfig {
  events: DemoEvent[]
  activeEventId: string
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
