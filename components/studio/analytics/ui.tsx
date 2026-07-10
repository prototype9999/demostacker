'use client'

import type { ReactNode } from 'react'
import type { FollowUpStatus, ShareGateMode } from '@/lib/studio/share-types'

// Small shared pieces for the Analytics views. Token-styled per
// docs/DESIGN_SYSTEM.md — no hardcoded colors beyond the sanctioned brand pair.

/** Status chip colors on theme tokens: hot=rose, engaged=teal, stalled=amber. */
const STATUS_STYLE: Record<FollowUpStatus, { bg: string; fg: string }> = {
  hot: { bg: 'var(--rose-soft)', fg: 'var(--rose)' },
  engaged: { bg: 'var(--teal-soft)', fg: 'var(--teal)' },
  stalled: { bg: 'rgba(245,158,11,0.16)', fg: '#b45309' },
  none: { bg: 'var(--surface-hover)', fg: 'var(--text-muted)' },
}

export function StatusChip({ status, label }: { status: FollowUpStatus; label: string }) {
  const s = STATUS_STYLE[status]
  return (
    <span
      className="whitespace-nowrap"
      style={{
        display: 'inline-flex', fontSize: 11, fontWeight: 800, padding: '3px 10px',
        borderRadius: 'var(--r-pill)', background: s.bg, color: s.fg,
      }}
    >
      {label}
    </span>
  )
}

/** KPI tile matching the mock: label, big value, delta/note line. */
export function KpiCard({
  label,
  value,
  mono,
  delta,
  note,
}: {
  label: string
  value: string
  /** Numeric-style value (durations) rendered in the mono face. */
  mono?: boolean
  /** Positive deltas render green; the note follows dimmed. */
  delta?: string
  note?: string
}) {
  const positive = delta?.startsWith('▲') || delta?.startsWith('+')
  const negative = delta?.startsWith('▼') || delta?.startsWith('-')
  return (
    <div
      style={{
        background: 'var(--surface)', border: '1px solid var(--border)',
        borderRadius: 'var(--r-lg)', padding: '16px 18px',
      }}
    >
      <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-muted)' }}>{label}</div>
      <div
        className={mono ? 'mono' : undefined}
        style={{ fontSize: 29, fontWeight: mono ? 700 : 800, letterSpacing: '-0.03em', marginTop: 5 }}
      >
        {value}
      </div>
      <div style={{ fontSize: 12, fontWeight: 700, marginTop: 3 }}>
        {delta && (
          <span style={{ color: positive ? 'var(--green)' : negative ? 'var(--rose)' : 'var(--text-dim)' }}>
            {delta}
          </span>
        )}
        {note && <span style={{ color: 'var(--text-dim)' }}>{delta ? ' · ' : ''}{note}</span>}
      </div>
    </div>
  )
}

/** Deterministic gradient pairs for viewer avatars (token accents). */
const AVATAR_GRADIENTS = [
  'linear-gradient(150deg, var(--teal), var(--green))',
  'linear-gradient(150deg, var(--coral), var(--rose))',
  'linear-gradient(150deg, #818cf8, #6366f1)',
  'linear-gradient(150deg, #fbbf24, #d97706)',
  'linear-gradient(150deg, var(--primary), var(--primary-strong))',
]

function hashKey(key: string): number {
  let h = 0
  for (let i = 0; i < key.length; i++) h = (h * 31 + key.charCodeAt(i)) | 0
  return Math.abs(h)
}

export function initialsFor(name: string | null, email: string | null): string {
  const source = name?.trim() || email?.split('@')[0]?.replace(/[._-]+/g, ' ').trim() || ''
  if (!source) return '?'
  const parts = source.split(/\s+/).filter(Boolean)
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
}

/** Viewer avatar: identified = branded gradient + initials, anonymous = dashed "?". */
export function Avatar({
  viewerKey,
  name,
  email,
  size = 32,
  stacked,
}: {
  viewerKey: string
  name: string | null
  email: string | null
  size?: number
  /** Overlap into the previous avatar in an AvatarStack. */
  stacked?: boolean
}) {
  const anonymous = !name && !email
  const base: React.CSSProperties = {
    width: size, height: size, borderRadius: 999, flexShrink: 0,
    display: 'grid', placeItems: 'center',
    fontSize: Math.round(size * 0.34), fontWeight: 800, letterSpacing: '0.02em',
    marginLeft: stacked ? -8 : undefined,
    boxShadow: stacked ? '0 0 0 2px var(--panel)' : undefined,
  }
  if (anonymous) {
    return (
      <span
        style={{ ...base, background: 'var(--surface-hover)', color: 'var(--text-muted)', border: '1px dashed var(--border)' }}
      >
        ?
      </span>
    )
  }
  return (
    <span style={{ ...base, background: AVATAR_GRADIENTS[hashKey(viewerKey) % AVATAR_GRADIENTS.length], color: '#fff' }}>
      {initialsFor(name, email)}
    </span>
  )
}

/** Overlapping avatars for identified viewers + a "+N" bubble for anonymous. */
export function AvatarStack({
  named,
  anonCount,
  size = 26,
  max = 3,
}: {
  named: { key: string; name: string | null; email: string | null }[]
  anonCount: number
  size?: number
  max?: number
}) {
  const shown = named.slice(0, max)
  const overflow = named.length - shown.length + anonCount
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center' }}>
      {shown.map((v, i) => (
        <Avatar key={v.key} viewerKey={v.key} name={v.name} email={v.email} size={size} stacked={i > 0} />
      ))}
      {overflow > 0 && (
        <span
          style={{
            width: size, height: size, borderRadius: 999, marginLeft: shown.length > 0 ? -8 : 0,
            display: 'grid', placeItems: 'center', fontSize: Math.round(size * 0.36), fontWeight: 800,
            background: 'var(--surface-hover)', color: 'var(--text-muted)',
            border: '1px dashed var(--border)', boxShadow: shown.length > 0 ? '0 0 0 2px var(--panel)' : undefined,
          }}
        >
          +{overflow}
        </span>
      )}
    </span>
  )
}

/** Gate-mode chip shown next to a share title ("Email required" etc.). */
export function GateChip({ mode, labels }: { mode: ShareGateMode; labels: Record<ShareGateMode, string> }) {
  if (mode === 'none') {
    return (
      <span
        style={{
          display: 'inline-flex', fontSize: 11, fontWeight: 800, padding: '3px 10px',
          borderRadius: 'var(--r-pill)', background: 'var(--surface-hover)', color: 'var(--text-muted)',
        }}
      >
        {labels.none}
      </span>
    )
  }
  return (
    <span
      style={{
        display: 'inline-flex', fontSize: 11, fontWeight: 800, padding: '3px 10px',
        borderRadius: 'var(--r-pill)', background: 'var(--primary-soft)', color: 'var(--primary-ink)',
      }}
    >
      {labels[mode]}
    </span>
  )
}

export function Notice({ children }: { children: ReactNode }) {
  return (
    <div
      className="rounded-xl p-10 text-center text-sm"
      style={{ border: '1px dashed var(--border)', color: 'var(--text-muted)' }}
    >
      {children}
    </div>
  )
}

/** Dim uppercase section label used inside cards. */
export function UpLabel({ children }: { children: ReactNode }) {
  return (
    <span
      style={{
        fontSize: 11, fontWeight: 800, letterSpacing: '0.09em', textTransform: 'uppercase',
        color: 'var(--text-dim)',
      }}
    >
      {children}
    </span>
  )
}

export function Chevron() {
  return <span style={{ color: 'var(--text-dim)' }}>›</span>
}
