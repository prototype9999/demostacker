export type ContentType = 'video' | 'image' | 'pdf' | 'slides' | 'embed'

export interface Video {
  id: string
  title: string
  url: string
  content_type?: ContentType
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
  tile_favorites?: string[]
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
