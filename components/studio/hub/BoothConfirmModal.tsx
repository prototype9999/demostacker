'use client'

import { useTranslation } from 'react-i18next'
import type { Hub } from '@/lib/studio/hub-types'
import Modal from '@/components/ui/Modal'

/**
 * Confirmation for the exclusive booth switch: enabling replaces the Booth
 * View's content (and un-booths the previous stack); disabling falls the booth
 * back to its default content. Shared by the editor toolbar toggle and the
 * hub list kebab.
 */
export default function BoothConfirmModal({
  hub,
  mode,
  previousName,
  busy,
  onConfirm,
  onClose,
}: {
  hub: Hub
  mode: 'enable' | 'disable'
  /** Name of the stack currently on the booth, when enabling would replace it. */
  previousName?: string | null
  busy?: boolean
  onConfirm: () => void
  onClose: () => void
}) {
  const { t } = useTranslation()
  const enable = mode === 'enable'
  const body = { margin: 0, fontSize: 13.5, color: 'var(--text-muted)', lineHeight: 1.55 } as const
  return (
    <Modal
      open
      onClose={onClose}
      maxWidth={460}
      title={t(enable ? 'contentHub.boothConfirm.enableTitle' : 'contentHub.boothConfirm.disableTitle', { name: hub.name })}
    >
      <div className="hub-app">
        <p style={body}>
          {t(enable ? 'contentHub.boothConfirm.enableBody' : 'contentHub.boothConfirm.disableBody', { name: hub.name })}
        </p>
        {enable && previousName && (
          <p style={{ ...body, marginTop: 8 }}>{t('contentHub.boothConfirm.enableReplaces', { prev: previousName })}</p>
        )}
        <div className="mfoot">
          <button className="btn btng" onClick={onClose}>{t('contentHub.boothConfirm.cancel')}</button>
          <button className="btn btnp" disabled={busy} onClick={onConfirm}>
            {t(enable ? 'contentHub.boothConfirm.enableCta' : 'contentHub.boothConfirm.disableCta')}
          </button>
        </div>
      </div>
    </Modal>
  )
}
