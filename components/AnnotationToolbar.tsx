'use client'

import { useTranslation } from 'react-i18next'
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

const TOOL_DEFS: { type: ToolType; icon: string; key: string }[] = [
  { type: 'pen', icon: '✏️', key: 'pen' },
  { type: 'line', icon: '╱', key: 'line' },
  { type: 'arrow', icon: '→', key: 'arrow' },
  { type: 'circle', icon: '○', key: 'circle' },
  { type: 'rect', icon: '□', key: 'rect' },
  { type: 'text', icon: 'T', key: 'text' },
  { type: 'eraser', icon: '⌫', key: 'eraser' },
]

const COLOR_DEFS = [
  { hex: '#EF4444', key: 'red' },
  { hex: '#FACC15', key: 'yellow' },
  { hex: '#3B82F6', key: 'blue' },
  { hex: '#22C55E', key: 'green' },
  { hex: '#FFFFFF', key: 'white' },
  { hex: '#111111', key: 'black' },
]

const STROKE_DEFS = [
  { value: 1, key: 'thin', size: 2 },
  { value: 2, key: 'medium', size: 4 },
  { value: 4, key: 'thick', size: 7 },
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
  const { t } = useTranslation()

  return (
    <div
      className="flex items-center gap-3 px-4 py-2.5 rounded-xl shadow-2xl border border-white/10 no-select"
      style={{ backgroundColor: 'rgba(20, 10, 0, 0.92)', backdropFilter: 'blur(8px)' }}
    >
      {/* Tool buttons */}
      <div className="flex items-center gap-1">
        {TOOL_DEFS.map((td) => (
          <button
            key={td.type}
            onClick={() => onTool(td.type)}
            title={t(`toolbar.${td.key}`)}
            className="w-11 h-11 rounded-lg flex items-center justify-center text-lg font-bold transition-all duration-100 focus:outline-none"
            style={{
              backgroundColor: tool === td.type ? '#6366F1' : 'transparent',
              color: tool === td.type ? '#fff' : '#E5E5E5',
              border: tool === td.type ? '2px solid #6366F1' : '2px solid transparent',
              fontSize: td.type === 'text' ? '16px' : undefined,
            }}
            onMouseEnter={(e) => {
              if (tool !== td.type) e.currentTarget.style.backgroundColor = '#1E3460'
            }}
            onMouseLeave={(e) => {
              if (tool !== td.type) e.currentTarget.style.backgroundColor = 'transparent'
            }}
          >
            {td.icon}
          </button>
        ))}
      </div>

      <div className="w-px h-8 bg-white/10" />

      {/* Color swatches */}
      <div className="flex items-center gap-1.5">
        {COLOR_DEFS.map((c) => (
          <button
            key={c.hex}
            onClick={() => onColor(c.hex)}
            title={t(`toolbar.${c.key}`)}
            className="rounded-full transition-all duration-100 focus:outline-none"
            style={{
              width: color === c.hex ? 28 : 22,
              height: color === c.hex ? 28 : 22,
              backgroundColor: c.hex,
              border: color === c.hex
                ? '3px solid #6366F1'
                : c.hex === '#FFFFFF'
                ? '2px solid rgba(255,255,255,0.3)'
                : '2px solid transparent',
              boxShadow: color === c.hex ? '0 0 0 1px #6366F1' : 'none',
            }}
          />
        ))}
      </div>

      <div className="w-px h-8 bg-white/10" />

      {/* Stroke width */}
      <div className="flex items-center gap-1.5">
        {STROKE_DEFS.map((s) => (
          <button
            key={s.value}
            onClick={() => onStroke(s.value)}
            title={t(`toolbar.${s.key}`)}
            className="w-10 h-11 flex items-center justify-center rounded-lg transition-all duration-100 focus:outline-none"
            style={{
              backgroundColor: strokeWidth === s.value ? '#6366F1' : 'transparent',
              border: strokeWidth === s.value ? '2px solid #6366F1' : '2px solid transparent',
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
          title={t('toolbar.undo')}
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
          title={t('toolbar.clearAll')}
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
        title={t('toolbar.stopAnnotating')}
        className="h-9 px-3 rounded-lg flex items-center gap-1.5 text-sm font-semibold transition-all duration-100 focus:outline-none"
        style={{ backgroundColor: '#6366F1', color: '#000' }}
      >
        {t('toolbar.stop')}
      </button>
    </div>
  )
}
