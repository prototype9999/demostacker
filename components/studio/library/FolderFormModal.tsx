'use client'

import { useState } from 'react'
import type { TFunction } from 'i18next'
import Modal from '@/components/ui/Modal'
import type { OrgFolder } from '@/lib/studio/org-library-service'

// Admin folder management: create ("New folder") or manage (rename /
// description / delete). Deletion is only offered while the folder is empty —
// items would silently fall out of any folder otherwise (FK sets null).

export default function FolderFormModal({
  folder,
  itemCount,
  busy,
  t,
  onClose,
  onCreate,
  onSave,
  onDelete,
}: {
  /** null = create mode. */
  folder: OrgFolder | null
  itemCount: number
  busy: boolean
  t: TFunction
  onClose: () => void
  onCreate: (name: string, description: string) => void
  onSave: (folder: OrgFolder, name: string, description: string) => void
  onDelete: (folder: OrgFolder) => void
}) {
  const [name, setName] = useState(folder?.name ?? '')
  const [description, setDescription] = useState(folder?.description ?? '')
  const valid = name.trim().length > 0 && name.trim().length <= 80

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
    <Modal
      open
      onClose={onClose}
      title={folder ? t('orgLibrary.folders.manageTitle') : t('orgLibrary.bar.newFolder')}
      subtitle={folder ? folder.name : undefined}
    >
      <div className="flex flex-col gap-3.5 px-[22px] py-4">
        <label className="flex flex-col gap-1.5 text-[12.5px] font-bold" style={{ color: 'var(--text-muted)' }}>
          {t('orgLibrary.folders.nameLabel')}
          <input
            style={inputStyle}
            value={name}
            maxLength={80}
            onChange={(e) => setName(e.target.value)}
            placeholder={t('orgLibrary.folders.namePlaceholder')}
          />
        </label>
        <label className="flex flex-col gap-1.5 text-[12.5px] font-bold" style={{ color: 'var(--text-muted)' }}>
          {t('orgLibrary.folders.descLabel')}
          <textarea
            style={{ ...inputStyle, minHeight: 64, resize: 'vertical' }}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder={t('orgLibrary.folders.descPlaceholder')}
          />
        </label>
        <div className="flex items-center gap-2 pt-1">
          {folder && (
            <button
              onClick={() => onDelete(folder)}
              disabled={busy || itemCount > 0}
              title={itemCount > 0 ? t('orgLibrary.folders.deleteBlocked') : undefined}
              className="px-3.5 py-2 rounded-lg text-[13px] font-bold disabled:opacity-50"
              style={{ background: 'transparent', color: 'var(--rose)', border: '1px solid var(--border)' }}
            >
              {t('library.delete')}
            </button>
          )}
          <div className="flex-1" />
          <button
            onClick={onClose}
            className="px-3.5 py-2 rounded-lg text-[13px] font-bold"
            style={{ background: 'var(--surface)', color: 'var(--text)', border: '1px solid var(--border)' }}
          >
            {t('library.cancel')}
          </button>
          <button
            onClick={() => (folder ? onSave(folder, name.trim(), description) : onCreate(name.trim(), description))}
            disabled={!valid || busy}
            className="px-3.5 py-2 rounded-lg text-[13px] font-bold text-white disabled:opacity-50"
            style={{ background: '#FA7A05' }}
          >
            {busy ? '…' : folder ? t('orgLibrary.folders.saveFolder') : t('orgLibrary.folders.createFolder')}
          </button>
        </div>
      </div>
    </Modal>
  )
}
