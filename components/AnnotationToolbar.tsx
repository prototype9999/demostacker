'use client'

import { ToolType, Shape } from '@/lib/types'

interface Props {
  tool: ToolType
  color: string
  strokeWidth: number
  shapes: Shape[]
  onTool: (t: ToolType) => void
  onColor: (c: string) => void
  onStroke: (w: number) => void
  onClear: () => void
  onUndo: () => void
  onStop: () => void
}

const TOOLS: { type: ToolType; icon: string; label: string }[] = [
  { type: 'pen', icon: '✏️', label: 'Pen' },
  { type: 'line', icon: '╱', label: 'Line' },
  { type: 'arrow', icon: '→', label: 'Arrow' },
  { type: 'circle', icon: '○', label: 'Circle' },
  { type: 'rect', icon: '□', label: 'Rectangle' },
  { type: 'text', icon: 'T', label: 'Text' },
  { type: 'eraser', icon: '⌫', label: 'Undo last' },
]

const COLORS = [
  { hex: '#EF4444', label: 'Red' },
  { hex: '#FACC15', label: 'Yellow' },
  { hex: '#3B82F6', label: 'Blue' },
  { hex: '#22C55E', label: 'Green' },
  { hex: '#FFFFFF', label: 'White' },
  { hex: '#111111', label: 'Black' },
]

const STROKES = [
  { value: 1, label: 'Thin', size: 2 },
  { value: 2, label: 'Medium', size: 4 },
  { value: 4, label: 'Thick', size: 7 },
]

export default function AnnotationToolbar({
  tool,
  color,
  strokeWidth,
  shapes,
  onTool,
  onColor,
  onStroke,
  onClear,
  onUndo,
  onStop,
}: Props) {
  return (
    <div
      className="flex items-center gap-3 px-4 py-2.5 rounded-xl shadow-2xl border border-white/10 no-select"
      style={{ backgroundColor: 'rgba(20, 10, 0, 0.92)', backdropFilter: 'blur(8px)' }}
    >
      {/* Tool buttons */}
      <div className="flex items-center gap-1">
        {TOOLS.map((t) => (
          <button
            key={t.type}
            onClick={() => onTool(t.type)}
            title={t.label}
            className="w-11 h-11 rounded-lg flex items-center justify-center text-lg font-bold transition-all duration-100 focus:outline-none"
            style={{
              backgroundColor: tool === t.type ? '#FCA311' : 'transparent',
              color: tool === t.type ? '#fff' : '#E5E5E5',
              border: tool === t.type ? '2px solid #FCA311' : '2px solid transparent',
              fontSize: t.type === 'text' ? '16px' : undefined,
            }}
            onMouseEnter={(e) => {
              if (tool !== t.type) e.currentTarget.style.backgroundColor = '#1E3460'
            }}
            onMouseLeave={(e) => {
              if (tool !== t.type) e.currentTarget.style.backgroundColor = 'transparent'
            }}
          >
            {t.icon}
          </button>
        ))}
      </div>

      <div className="w-px h-8 bg-white/10" />

      {/* Color swatches */}
      <div className="flex items-center gap-1.5">
        {COLORS.map((c) => (
          <button
            key={c.hex}
            onClick={() => onColor(c.hex)}
            title={c.label}
            className="rounded-full transition-all duration-100 focus:outline-none"
            style={{
              width: color === c.hex ? 28 : 22,
              height: color === c.hex ? 28 : 22,
              backgroundColor: c.hex,
              border: color === c.hex
                ? '3px solid #FCA311'
                : c.hex === '#FFFFFF'
                ? '2px solid rgba(255,255,255,0.3)'
                : '2px solid transparent',
              boxShadow: color === c.hex ? '0 0 0 1px #FCA311' : 'none',
            }}
          />
        ))}
      </div>

      <div className="w-px h-8 bg-white/10" />

      {/* Stroke width */}
      <div className="flex items-center gap-1.5">
        {STROKES.map((s) => (
          <button
            key={s.value}
            onClick={() => onStroke(s.value)}
            title={s.label}
            className="w-10 h-11 flex items-center justify-center rounded-lg transition-all duration-100 focus:outline-none"
            style={{
              backgroundColor: strokeWidth === s.value ? '#FCA311' : 'transparent',
              border: strokeWidth === s.value ? '2px solid #FCA311' : '2px solid transparent',
            }}
            onMouseEnter={(e) => {
              if (strokeWidth !== s.value) e.currentTarget.style.backgroundColor = '#1E3460'
            }}
            onMouseLeave={(e) => {
              if (strokeWidth !== s.value) e.currentTarget.style.backgroundColor = 'transparent'
            }}
          >
            <div
              className="rounded-full"
              style={{
                width: s.size * 3,
                height: s.size,
                backgroundColor: strokeWidth === s.value ? '#fff' : '#E5E5E5',
              }}
            />
          </button>
        ))}
      </div>

      <div className="w-px h-8 bg-white/10" />

      {/* Undo + Clear */}
      <div className="flex items-center gap-1">
        <button
          onClick={onUndo}
          disabled={shapes.length === 0}
          title="Undo"
          className="w-11 h-11 rounded-lg flex items-center justify-center text-base transition-all duration-100 focus:outline-none disabled:opacity-30"
          style={{ color: '#E5E5E5' }}
          onMouseEnter={(e) => { e.currentTarget.style.backgroundColor = '#1E3460' }}
          onMouseLeave={(e) => { e.currentTarget.style.backgroundColor = 'transparent' }}
        >
          ↩
        </button>
        <button
          onClick={onClear}
          disabled={shapes.length === 0}
          title="Clear all"
          className="w-11 h-11 rounded-lg flex items-center justify-center text-base transition-all duration-100 focus:outline-none disabled:opacity-30"
          style={{ color: '#E5E5E5' }}
          onMouseEnter={(e) => { e.currentTarget.style.backgroundColor = '#1E3460' }}
          onMouseLeave={(e) => { e.currentTarget.style.backgroundColor = 'transparent' }}
        >
          🗑
        </button>
      </div>

      <div className="w-px h-8 bg-white/10" />

      {/* Stop annotating */}
      <button
        onClick={onStop}
        title="Stop annotating"
        className="h-9 px-3 rounded-lg flex items-center gap-1.5 text-sm font-semibold transition-all duration-100 focus:outline-none"
        style={{ backgroundColor: '#FCA311', color: '#000' }}
      >
        ✕ Stop
      </button>
    </div>
  )
}
