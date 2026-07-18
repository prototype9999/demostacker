'use client'

import * as DropdownMenu from '@radix-ui/react-dropdown-menu'
import { useTranslation } from 'react-i18next'
import type { ReactNode } from 'react'

export interface MenuItem {
  label: string
  onSelect: () => void
  danger?: boolean
  disabled?: boolean
  /** Optional 14px leading icon. */
  icon?: ReactNode
  /** Optional second line under the label. */
  sub?: string
  /** Right-aligned keyboard hint (e.g. "⌫"). */
  shortcut?: string
  /** Greyed with a "Soon" badge and non-interactive. */
  soon?: boolean
  /** Right-aligned checkmark (e.g. the current section). */
  checked?: boolean
}

/** Items list may be interleaved with separators and small-caps headings. */
export type MenuEntry = MenuItem | { separator: true } | { heading: string }

/**
 * Accessible dropdown menu (Radix) styled on theme tokens. Used for the analytics
 * row actions, the Banner account menu and the step-card "⋯" menu.
 */
export default function Menu({
  trigger,
  items,
  align = 'end',
}: {
  trigger: ReactNode
  items: MenuEntry[]
  align?: 'start' | 'end'
}) {
  const { t } = useTranslation()
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>{trigger}</DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          className="cs-app"
          align={align}
          sideOffset={6}
          style={{
            zIndex: 120, minWidth: 190, padding: 5,
            background: 'var(--panel)', color: 'var(--text)',
            border: '1px solid var(--panel-border)', borderRadius: 'var(--r-md)',
            boxShadow: 'var(--sh-lg)', animation: 'cs-pop-tl 0.16s var(--ease)',
          }}
        >
          {items.map((entry, i) => {
            if ('separator' in entry) {
              return <DropdownMenu.Separator key={i} style={{ height: 1, margin: '5px 4px', background: 'var(--border)' }} />
            }
            if ('heading' in entry) {
              return (
                <div key={i} className="px-2.5 pt-1.5 pb-1 text-[10px] font-bold uppercase tracking-wide" style={{ color: 'var(--text-dim)' }}>
                  {entry.heading}
                </div>
              )
            }
            const item = entry
            const off = item.disabled || item.soon
            return (
              <DropdownMenu.Item
                key={i}
                disabled={off}
                onSelect={off ? undefined : item.onSelect}
                data-danger={item.danger ? '' : undefined}
                className="cs-menu-item"
                style={{
                  display: 'flex', alignItems: 'center', gap: 8,
                  padding: item.sub ? '6px 10px' : '8px 10px', borderRadius: 'var(--r-sm)', fontSize: 13.5, fontWeight: 600,
                  color: item.danger ? 'var(--rose)' : 'var(--text)',
                  cursor: off ? 'default' : 'pointer', outline: 'none', userSelect: 'none',
                  opacity: off ? 0.5 : 1,
                }}
              >
                {item.icon && <span className="shrink-0 grid place-items-center" style={{ width: 16, color: item.danger ? 'var(--rose)' : 'var(--text-muted)' }}>{item.icon}</span>}
                <span className="flex-1 min-w-0">
                  <span className="block truncate">{item.label}</span>
                  {item.sub && <span className="block text-[10.5px] font-medium truncate" style={{ color: 'var(--text-muted)' }}>{item.sub}</span>}
                </span>
                {item.soon && (
                  <span className="text-[9px] font-bold uppercase tracking-wide px-1.5 py-0.5 rounded-full shrink-0" style={{ background: 'var(--surface)', color: 'var(--text-dim)', border: '1px solid var(--border)' }}>
                    {t('studio.soon')}
                  </span>
                )}
                {item.shortcut && !item.soon && (
                  <span className="shrink-0 font-mono text-[10.5px]" style={{ color: 'var(--text-dim)' }}>{item.shortcut}</span>
                )}
                {item.checked && (
                  <svg className="shrink-0" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"><path d="M20 6 9 17l-5-5" /></svg>
                )}
              </DropdownMenu.Item>
            )
          })}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  )
}
