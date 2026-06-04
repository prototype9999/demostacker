'use client'

import { useState } from 'react'
import type { Hotspot as HotspotType } from '@/lib/studio/types'

// A single highlight region positioned with normalized (0..1) geometry, so it
// scales with whatever container it's rendered in.
export default function Hotspot({ hotspot }: { hotspot: HotspotType }) {
  const [open, setOpen] = useState(false)
  const hasTooltip = !!(hotspot.tooltip || hotspot.label)

  return (
    <div
      className="absolute"
      style={{
        left: `${hotspot.x * 100}%`,
        top: `${hotspot.y * 100}%`,
        width: `${hotspot.w * 100}%`,
        height: `${hotspot.h * 100}%`,
      }}
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
      onClick={() => setOpen((o) => !o)}
    >
      <div
        className="w-full h-full rounded-md cursor-pointer transition-shadow"
        style={{
          border: '2px solid #6366F1',
          boxShadow: '0 0 0 9999px rgba(0,0,0,0)',
          background: 'rgba(99,102,241,0.12)',
          animation: 'studio-pulse 2s ease-in-out infinite',
        }}
      />
      {hotspot.label && (
        <span
          className="absolute -top-2 -left-2 px-1.5 py-0.5 rounded text-[10px] font-bold text-white whitespace-nowrap"
          style={{ background: '#6366F1' }}
        >
          {hotspot.label}
        </span>
      )}
      {open && hasTooltip && hotspot.tooltip && (
        <div
          className="absolute left-1/2 -translate-x-1/2 mt-1 px-3 py-2 rounded-lg text-xs max-w-[240px] z-20"
          style={{
            top: '100%',
            background: '#14213D',
            color: '#fff',
            boxShadow: '0 8px 24px rgba(0,0,0,0.3)',
          }}
        >
          {hotspot.tooltip}
        </div>
      )}
      <style jsx>{`
        @keyframes studio-pulse {
          0%, 100% { box-shadow: 0 0 0 0 rgba(99, 102, 241, 0.4); }
          50% { box-shadow: 0 0 0 6px rgba(99, 102, 241, 0); }
        }
      `}</style>
    </div>
  )
}
