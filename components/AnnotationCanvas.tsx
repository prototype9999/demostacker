'use client'

import { useRef, useEffect, useState, useCallback, forwardRef, useImperativeHandle } from 'react'
import { Shape, Point, ToolType } from '@/lib/types'

interface Props {
  active: boolean
  tool: ToolType
  color: string
  strokeWidth: number
  shapes: Shape[]
  onShapesChange: (shapes: Shape[]) => void
}

function getCanvasPoint(canvas: HTMLCanvasElement, e: React.PointerEvent): Point {
  const rect = canvas.getBoundingClientRect()
  return {
    x: (e.clientX - rect.left) * (canvas.width / rect.width),
    y: (e.clientY - rect.top) * (canvas.height / rect.height),
  }
}

function drawShape(ctx: CanvasRenderingContext2D, shape: Shape) {
  ctx.save()
  ctx.strokeStyle = shape.color
  ctx.fillStyle = shape.color
  ctx.lineWidth = shape.strokeWidth
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'

  switch (shape.type) {
    case 'pen': {
      if (!shape.points || shape.points.length < 2) break
      ctx.beginPath()
      ctx.moveTo(shape.points[0].x, shape.points[0].y)
      for (let i = 1; i < shape.points.length; i++) {
        ctx.lineTo(shape.points[i].x, shape.points[i].y)
      }
      ctx.stroke()
      break
    }

    case 'line': {
      if (!shape.start || !shape.end) break
      ctx.beginPath()
      ctx.moveTo(shape.start.x, shape.start.y)
      ctx.lineTo(shape.end.x, shape.end.y)
      ctx.stroke()
      break
    }

    case 'arrow': {
      if (!shape.start || !shape.end) break
      const dx = shape.end.x - shape.start.x
      const dy = shape.end.y - shape.start.y
      const angle = Math.atan2(dy, dx)
      const headLen = Math.max(16, shape.strokeWidth * 5)

      ctx.beginPath()
      ctx.moveTo(shape.start.x, shape.start.y)
      ctx.lineTo(shape.end.x, shape.end.y)
      ctx.stroke()

      // Arrowhead
      ctx.beginPath()
      ctx.moveTo(shape.end.x, shape.end.y)
      ctx.lineTo(
        shape.end.x - headLen * Math.cos(angle - Math.PI / 6),
        shape.end.y - headLen * Math.sin(angle - Math.PI / 6)
      )
      ctx.moveTo(shape.end.x, shape.end.y)
      ctx.lineTo(
        shape.end.x - headLen * Math.cos(angle + Math.PI / 6),
        shape.end.y - headLen * Math.sin(angle + Math.PI / 6)
      )
      ctx.stroke()
      break
    }

    case 'circle': {
      if (!shape.start || !shape.end) break
      const rx = Math.abs(shape.end.x - shape.start.x) / 2
      const ry = Math.abs(shape.end.y - shape.start.y) / 2
      const cx = (shape.start.x + shape.end.x) / 2
      const cy = (shape.start.y + shape.end.y) / 2
      ctx.beginPath()
      ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2)
      ctx.stroke()
      break
    }

    case 'rect': {
      if (!shape.start || !shape.end) break
      ctx.beginPath()
      ctx.strokeRect(
        shape.start.x,
        shape.start.y,
        shape.end.x - shape.start.x,
        shape.end.y - shape.start.y
      )
      break
    }

    case 'text': {
      if (!shape.start || !shape.text) break
      ctx.font = `bold ${shape.strokeWidth * 8 + 16}px Inter, sans-serif`
      ctx.fillText(shape.text, shape.start.x, shape.start.y)
      break
    }
  }

  ctx.restore()
}

function redrawAll(canvas: HTMLCanvasElement, shapes: Shape[], current?: Shape) {
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  ctx.clearRect(0, 0, canvas.width, canvas.height)
  for (const s of shapes) drawShape(ctx, s)
  if (current) drawShape(ctx, current)
}

export default function AnnotationCanvas({
  active,
  tool,
  color,
  strokeWidth,
  shapes,
  onShapesChange,
}: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [currentShape, setCurrentShape] = useState<Shape | null>(null)
  const [textInput, setTextInput] = useState<{ x: number; y: number } | null>(null)
  const [textValue, setTextValue] = useState('')
  const isDrawing = useRef(false)

  // Resize canvas to match display size
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const resize = () => {
      const rect = canvas.getBoundingClientRect()
      canvas.width = rect.width
      canvas.height = rect.height
      redrawAll(canvas, shapes)
    }
    resize()
    const ro = new ResizeObserver(resize)
    ro.observe(canvas)
    return () => ro.disconnect()
  }, [])

  // Redraw whenever shapes or currentShape changes
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    redrawAll(canvas, shapes, currentShape ?? undefined)
  }, [shapes, currentShape])

  const handlePointerDown = useCallback(
    (e: React.PointerEvent<HTMLCanvasElement>) => {
      if (!active) return
      const canvas = canvasRef.current
      if (!canvas) return
      e.currentTarget.setPointerCapture(e.pointerId)

      if (tool === 'eraser') return // handled on up
      if (tool === 'text') {
        const pt = getCanvasPoint(canvas, e)
        setTextInput(pt)
        setTextValue('')
        return
      }

      isDrawing.current = true
      const pt = getCanvasPoint(canvas, e)
      const newShape: Shape =
        tool === 'pen'
          ? { type: 'pen', color, strokeWidth, points: [pt] }
          : { type: tool, color, strokeWidth, start: pt, end: pt }
      setCurrentShape(newShape)
    },
    [active, tool, color, strokeWidth]
  )

  const handlePointerMove = useCallback(
    (e: React.PointerEvent<HTMLCanvasElement>) => {
      if (!active || !isDrawing.current || !currentShape) return
      const canvas = canvasRef.current
      if (!canvas) return
      const pt = getCanvasPoint(canvas, e)

      if (currentShape.type === 'pen') {
        setCurrentShape((s) =>
          s ? { ...s, points: [...(s.points ?? []), pt] } : s
        )
      } else {
        setCurrentShape((s) => (s ? { ...s, end: pt } : s))
      }
    },
    [active, currentShape]
  )

  const handlePointerUp = useCallback(
    (e: React.PointerEvent<HTMLCanvasElement>) => {
      if (!active) return
      const canvas = canvasRef.current
      if (!canvas) return

      if (tool === 'eraser') {
        // Remove last shape (simple undo-like eraser)
        onShapesChange(shapes.slice(0, -1))
        return
      }

      if (!isDrawing.current || !currentShape) return
      isDrawing.current = false

      // Only commit if the shape has meaningful size
      const isTrivial =
        currentShape.type !== 'pen' &&
        currentShape.start &&
        currentShape.end &&
        Math.abs(currentShape.end.x - currentShape.start.x) < 3 &&
        Math.abs(currentShape.end.y - currentShape.start.y) < 3

      if (!isTrivial) {
        onShapesChange([...shapes, currentShape])
      }
      setCurrentShape(null)
    },
    [active, tool, currentShape, shapes, onShapesChange]
  )

  const handleTextSubmit = () => {
    if (!textInput || !textValue.trim()) {
      setTextInput(null)
      return
    }
    const shape: Shape = {
      type: 'text',
      color,
      strokeWidth,
      start: textInput,
      text: textValue.trim(),
    }
    onShapesChange([...shapes, shape])
    setTextInput(null)
    setTextValue('')
  }

  return (
    <>
      <canvas
        ref={canvasRef}
        className="absolute inset-0 z-20"
        style={{
          pointerEvents: active ? 'auto' : 'none',
          cursor: active
            ? tool === 'eraser'
              ? 'cell'
              : tool === 'text'
              ? 'text'
              : 'crosshair'
            : 'none',
          touchAction: 'none',
        }}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
      />

      {/* Inline text input overlay */}
      {textInput && (
        <input
          autoFocus
          className="absolute z-30 bg-transparent outline-none border-b-2 text-white font-bold"
          style={{
            left: textInput.x,
            top: textInput.y - 24,
            color,
            borderColor: color,
            fontSize: `${strokeWidth * 8 + 16}px`,
            minWidth: 120,
          }}
          value={textValue}
          onChange={(e) => setTextValue(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') handleTextSubmit()
            if (e.key === 'Escape') { setTextInput(null); setTextValue('') }
          }}
          onBlur={handleTextSubmit}
          placeholder="Type here…"
        />
      )}
    </>
  )
}
