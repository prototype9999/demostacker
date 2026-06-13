'use client'

import * as DropdownMenu from '@radix-ui/react-dropdown-menu'
import type { ReactNode } from 'react'

export interface MenuItem {
  label: string
  onSelect: () => void
  danger?: boolean
  disabled?: boolean
}

/**
 * Accessible dropdown menu (Radix) styled on theme tokens. Used for the analytics
 * row actions and the Banner account menu.
 */
export default function Menu({
  trigger,
  items,
  align = 'end',
}: {
  trigger: ReactNode
  items: MenuItem[]
  align?: 'start' | 'end'
}) {
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>{trigger}</DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          className="cs-app"
          align={align}
          sideOffset={6}
          style={{
            zIndex: 120, minWidth: 180, padding: 5,
            background: 'var(--panel)', color: 'var(--text)',
            border: '1px solid var(--panel-border)', borderRadius: 'var(--r-md)',
            boxShadow: 'var(--sh-lg)', animation: 'cs-pop-tl 0.16s var(--ease)',
          }}
        >
          {items.map((item, i) => (
            <DropdownMenu.Item
              key={i}
              disabled={item.disabled}
              onSelect={item.onSelect}
              data-danger={item.danger ? '' : undefined}
              className="cs-menu-item"
              style={{
                display: 'flex', alignItems: 'center', gap: 8,
                padding: '8px 10px', borderRadius: 'var(--r-sm)', fontSize: 13.5, fontWeight: 600,
                color: item.danger ? 'var(--rose)' : 'var(--text)',
                cursor: item.disabled ? 'default' : 'pointer', outline: 'none', userSelect: 'none',
                opacity: item.disabled ? 0.45 : 1,
              }}
            >
              {item.label}
            </DropdownMenu.Item>
          ))}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  )
}
