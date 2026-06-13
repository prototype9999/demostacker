'use client'

import Link from 'next/link'
import clsx from 'clsx'

export interface SegmentItem {
  key: string
  label: string
  /** Render as a Link (nav) when set; otherwise a button (in-page tabs). */
  href?: string
  onSelect?: () => void
}

/**
 * Segmented pill control (prototype style): a rounded track with the active
 * segment lifted into an orange pill. Used for the studio sub-nav and in-page
 * tab groups. Styled on theme tokens.
 */
export default function SegmentedNav({
  items,
  activeKey,
  size = 'md',
  ariaLabel,
}: {
  items: SegmentItem[]
  activeKey: string
  size?: 'sm' | 'md'
  ariaLabel?: string
}) {
  const pad = size === 'sm' ? '6px 12px' : '8px 14px'
  const font = size === 'sm' ? 13 : 14

  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      style={{
        display: 'inline-flex', gap: 2, padding: 4, borderRadius: 'var(--r-pill)',
        background: 'var(--surface)', border: '1px solid var(--border)',
      }}
    >
      {items.map((item) => {
        const active = item.key === activeKey
        const style: React.CSSProperties = {
          padding: pad, borderRadius: 'var(--r-pill)', fontSize: font, fontWeight: 600,
          lineHeight: 1, whiteSpace: 'nowrap', border: 'none', cursor: 'pointer',
          textDecoration: 'none', transition: '0.16s var(--ease)',
          background: active ? 'var(--primary)' : 'transparent',
          color: active ? '#fff' : 'var(--text-muted)',
          boxShadow: active ? 'var(--sh-primary)' : 'none',
        }
        const cls = clsx('cs-seg-item', active && 'is-active')
        return item.href ? (
          <Link key={item.key} href={item.href} role="tab" aria-selected={active} className={cls} style={style}>
            {item.label}
          </Link>
        ) : (
          <button key={item.key} type="button" role="tab" aria-selected={active} onClick={item.onSelect} className={cls} style={style}>
            {item.label}
          </button>
        )
      })}
    </div>
  )
}
