'use client'

import { useState } from 'react'
import type { TFunction } from 'i18next'
import Modal from '@/components/ui/Modal'

// Creator "Request a folder" — a lightweight ask that notifies the org admins
// (no request table in v1; the notification is the request).

export default function RequestFolderModal({
  busy,
  t,
  onClose,
  onSubmit,
}: {
  busy: boolean
  t: TFunction
  onClose: () => void
  onSubmit: (name: string, reason: string) => void
}) {
  const [name, setName] = useState('')
  const [reason, setReason] = useState('')

  const inputStyle: React.CSSProperties = {
    width: '100%',
    padding: '9px 12px',
    borderRadius: 'var(--r-md)',
    background: 'var(--input-bg)',
    border: '1.5px solid var(--border)',
    color: 'var(--text)',
    fontSize: 14,
  }

  return (
    <Modal open onClose={onClose} title={t('orgLibrary.request.title')} subtitle={t('orgLibrary.request.subtitle')}>
      <div className="flex flex-col gap-3.5 px-[22px] py-4">
        <label className="flex flex-col gap-1.5 text-[12.5px] font-bold" style={{ color: 'var(--text-muted)' }}>
          {t('orgLibrary.folders.nameLabel')}
          <input
            style={inputStyle}
            value={name}
            maxLength={80}
            onChange={(e) => setName(e.target.value)}
            placeholder={t('orgLibrary.request.namePlaceholder')}
          />
        </label>
        <label className="flex flex-col gap-1.5 text-[12.5px] font-bold" style={{ color: 'var(--text-muted)' }}>
          {t('orgLibrary.request.reasonLabel')}
          <textarea
            style={{ ...inputStyle, minHeight: 72, resize: 'vertical' }}
            value={reason}
            maxLength={500}
            onChange={(e) => setReason(e.target.value)}
            placeholder={t('orgLibrary.request.reasonPlaceholder')}
          />
        </label>
        <div className="flex items-center justify-end gap-2 pt-1">
          <button
            onClick={onClose}
            className="px-3.5 py-2 rounded-lg text-[13px] font-bold"
            style={{ background: 'var(--surface)', color: 'var(--text)', border: '1px solid var(--border)' }}
          >
            {t('library.cancel')}
          </button>
          <button
            onClick={() => onSubmit(name.trim(), reason.trim())}
            disabled={!name.trim() || busy}
            className="px-3.5 py-2 rounded-lg text-[13px] font-bold text-white disabled:opacity-50"
            style={{ background: '#FA7A05' }}
          >
            {busy ? '…' : t('orgLibrary.request.sendCta')}
          </button>
        </div>
      </div>
    </Modal>
  )
}
