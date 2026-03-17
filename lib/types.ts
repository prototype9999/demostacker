export interface Video {
  id: string
  title: string
  url: string
}

export interface Topic {
  id: string
  name: string
  videos: Video[]
}

export interface AppConfig {
  loop_video_url: string
  topics: Topic[]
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
