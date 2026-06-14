'use client'

import * as Dialog from '@radix-ui/react-dialog'
import type { ReactNode } from 'react'

/**
 * Accessible modal dialog (Radix) on a SOLID elevated panel so it reads correctly
 * over the dim overlay — fixes the washed-out `var(--surface)` panels. Styled with
 * theme tokens so it tracks light/dark.
 */
export default function Modal({
  open,
  onClose,
  title,
  subtitle,
  children,
  maxWidth = 480,
}: {
  open: boolean
  onClose: () => void
  title?: ReactNode
  subtitle?: ReactNode
  children: ReactNode
  maxWidth?: number
}) {
  return (
    <Dialog.Root open={open} onOpenChange={(o) => { if (!o) onClose() }}>
      <Dialog.Portal>
        <Dialog.Overlay
          className="cs-app"
          style={{
            position: 'fixed', inset: 0, zIndex: 100,
            background: 'rgba(6,10,18,0.55)', backdropFilter: 'blur(3px)',
            animation: 'cs-fade 0.18s var(--ease)',
          }}
        />
        <Dialog.Content
          className="cs-app"
          onOpenAutoFocus={(e) => e.preventDefault()}
          style={{
            position: 'fixed', zIndex: 101,
            top: '50%', left: '50%', transform: 'translate(-50%, -50%)',
            width: `min(calc(100vw - 32px), ${maxWidth}px)`,
            maxHeight: 'calc(100vh - 48px)', overflowY: 'auto',
            background: 'var(--panel)', color: 'var(--text)',
            border: '1px solid var(--panel-border)', borderRadius: 'var(--r-xl)',
            boxShadow: 'var(--sh-lg)', animation: 'cs-pop 0.18s var(--ease)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12, padding: '20px 22px 0' }}>
            <div style={{ minWidth: 0 }}>
              {title && <Dialog.Title style={{ margin: 0, fontSize: 18, fontWeight: 800, letterSpacing: '-0.02em' }}>{title}</Dialog.Title>}
              {subtitle && <Dialog.Description style={{ margin: '3px 0 0', fontSize: 13, color: 'var(--text-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{subtitle}</Dialog.Description>}
            </div>
            <Dialog.Close asChild>
              <button
                aria-label="Close"
                style={{ border: 'none', background: 'none', color: 'var(--text-muted)', fontSize: 18, lineHeight: 1, cursor: 'pointer', padding: 4, borderRadius: 6 }}
              >✕</button>
            </Dialog.Close>
          </div>
          <div style={{ padding: '14px 22px 22px' }}>{children}</div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
