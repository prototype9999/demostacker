'use client'

import type { CSSProperties } from 'react'
import * as RSelect from '@radix-ui/react-select'

export interface SelectOption {
  value: string
  label: string
  /** Optional style for the option label (also shown in the trigger when selected). */
  style?: CSSProperties
  /** Optional dim tag shown after the label in the open list only. */
  hint?: string
}

/**
 * Accessible select (Radix) styled on theme tokens. Drop-in for native <select>
 * with a consistent trigger + floating panel that tracks light/dark.
 */
export default function Select({
  value,
  onValueChange,
  options,
  placeholder,
  disabled,
  ariaLabel,
}: {
  value: string
  onValueChange: (v: string) => void
  options: SelectOption[]
  placeholder?: string
  disabled?: boolean
  ariaLabel?: string
}) {
  return (
    <RSelect.Root value={value || undefined} onValueChange={onValueChange} disabled={disabled}>
      <RSelect.Trigger
        aria-label={ariaLabel}
        className="cs-select-trigger"
        style={{
          display: 'inline-flex', alignItems: 'center', justifyContent: 'space-between', gap: 8,
          width: '100%', padding: '9px 12px', borderRadius: 'var(--r-md)',
          background: 'var(--input-bg)', color: 'var(--text)',
          border: '1.5px solid var(--border)', font: 'inherit', fontSize: 14, cursor: disabled ? 'default' : 'pointer',
          opacity: disabled ? 0.6 : 1,
        }}
      >
        <RSelect.Value placeholder={placeholder} />
        <RSelect.Icon style={{ color: 'var(--text-muted)' }}>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><polyline points="6 9 12 15 18 9" /></svg>
        </RSelect.Icon>
      </RSelect.Trigger>
      <RSelect.Portal>
        <RSelect.Content
          className="cs-app"
          position="popper"
          sideOffset={6}
          style={{
            zIndex: 120, minWidth: 'var(--radix-select-trigger-width)',
            background: 'var(--panel)', color: 'var(--text)',
            border: '1px solid var(--panel-border)', borderRadius: 'var(--r-md)',
            boxShadow: 'var(--sh-lg)', overflow: 'hidden', animation: 'cs-pop-tl 0.16s var(--ease)',
          }}
        >
          <RSelect.Viewport style={{ padding: 5 }}>
            {options.map((o) => (
              <RSelect.Item
                key={o.value}
                value={o.value}
                className="cs-select-item"
                style={{
                  display: 'flex', alignItems: 'center', gap: 8,
                  padding: '8px 10px', borderRadius: 'var(--r-sm)', fontSize: 14,
                  color: 'var(--text)', cursor: 'pointer', outline: 'none', userSelect: 'none',
                }}
              >
                <RSelect.ItemText>
                  {o.style ? <span style={o.style}>{o.label}</span> : o.label}
                </RSelect.ItemText>
                {o.hint && (
                  <span style={{ marginLeft: 'auto', fontSize: 11.5, color: 'var(--text-dim)', fontWeight: 500 }}>{o.hint}</span>
                )}
              </RSelect.Item>
            ))}
          </RSelect.Viewport>
        </RSelect.Content>
      </RSelect.Portal>
    </RSelect.Root>
  )
}
