'use client'

import { useRef, useEffect, useState, useCallback } from 'react'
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
  // Keep a ref in sync with currentShape so pointer handlers never see stale closures
  const currentShapeRef = useRef<Shape | null>(null)
  const [textInput, setTextInput] = useState<{ x: number; y: number } | null>(null)
  const [textValue, setTextValue] = useState('')
  const isDrawing = useRef(false)
  // Keep refs for active/tool/color/strokeWidth so handlers always read latest values
  const activeRef = useRef(active)
  const toolRef = useRef(tool)
  const colorRef = useRef(color)
  const strokeWidthRef = useRef(strokeWidth)
  const shapesRef = useRef(shapes)

  useEffect(() => { activeRef.current = active }, [active])
  useEffect(() => { toolRef.current = tool }, [tool])
  useEffect(() => { colorRef.current = color }, [color])
  useEffect(() => { strokeWidthRef.current = strokeWidth }, [strokeWidth])
  useEffect(() => { shapesRef.current = shapes }, [shapes])

  const updateCurrentShape = useCallback((shape: Shape | null) => {
    currentShapeRef.current = shape
    setCurrentShape(shape)
  }, [])

  // Resize canvas intrinsic dimensions to match its CSS display size
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const parent = canvas.parentElement
    const resize = () => {
      const rect = canvas.getBoundingClientRect()
      if (rect.width === 0 || rect.height === 0) return
      canvas.width = rect.width
      canvas.height = rect.height
      redrawAll(canvas, shapesRef.current, currentShapeRef.current ?? undefined)
    }
    resize()
    // Observe the parent so we get notified when the container resizes
    const target = parent ?? canvas
    const ro = new ResizeObserver(resize)
    ro.observe(target)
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
      if (!activeRef.current) return
      const canvas = canvasRef.current
      if (!canvas) return
      e.currentTarget.setPointerCapture(e.pointerId)

      const currentTool = toolRef.current
      if (currentTool === 'eraser') return // handled on up
      if (currentTool === 'text') {
        const pt = getCanvasPoint(canvas, e)
        setTextInput(pt)
        setTextValue('')
        return
      }

      isDrawing.current = true
      const pt = getCanvasPoint(canvas, e)
      const c = colorRef.current
      const sw = strokeWidthRef.current
      const newShape: Shape =
        currentTool === 'pen'
          ? { type: 'pen', color: c, strokeWidth: sw, points: [pt] }
          : { type: currentTool, color: c, strokeWidth: sw, start: pt, end: pt }
      updateCurrentShape(newShape)
    },
    [updateCurrentShape]
  )

  const handlePointerMove = useCallback(
    (e: React.PointerEvent<HTMLCanvasElement>) => {
      if (!activeRef.current || !isDrawing.current) return
      const canvas = canvasRef.current
      if (!canvas) return
      const pt = getCanvasPoint(canvas, e)

      // Use functional updater — no stale closure on currentShape
      setCurrentShape((s) => {
        if (!s) return s
        const updated =
          s.type === 'pen'
            ? { ...s, points: [...(s.points ?? []), pt] }
            : { ...s, end: pt }
        currentShapeRef.current = updated
        return updated
      })
    },
    []
  )

  const handlePointerUp = useCallback(
    (e: React.PointerEvent<HTMLCanvasElement>) => {
      if (!activeRef.current) return
      const canvas = canvasRef.current
      if (!canvas) return

      if (toolRef.current === 'eraser') {
        onShapesChange(shapesRef.current.slice(0, -1))
        return
      }

      if (!isDrawing.current) return
      isDrawing.current = false

      const shape = currentShapeRef.current
      updateCurrentShape(null)
      if (!shape) return

      // Only commit if the shape has meaningful size
      const isTrivial =
        shape.type !== 'pen' &&
        shape.start &&
        shape.end &&
        Math.abs(shape.end.x - shape.start.x) < 3 &&
        Math.abs(shape.end.y - shape.start.y) < 3

      if (!isTrivial) {
        onShapesChange([...shapesRef.current, shape])
      }
    },
    [onShapesChange, updateCurrentShape]
  )

  const handleTextSubmit = useCallback(() => {
    if (!textInput || !textValue.trim()) {
      setTextInput(null)
      return
    }
    const shape: Shape = {
      type: 'text',
      color: colorRef.current,
      strokeWidth: strokeWidthRef.current,
      start: textInput,
      text: textValue.trim(),
    }
    onShapesChange([...shapesRef.current, shape])
    setTextInput(null)
    setTextValue('')
  }, [textInput, textValue, onShapesChange])

  return (
    <>
      <canvas
        ref={canvasRef}
        className="absolute inset-0 z-20"
        style={{
          width: '100%',
          height: '100%',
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
