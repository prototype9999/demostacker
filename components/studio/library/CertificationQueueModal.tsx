'use client'

import { useState } from 'react'
import type { TFunction } from 'i18next'
import Modal from '@/components/ui/Modal'
import Select from '@/components/ui/Select'
import type { OrgFolder, OrgLibraryItem } from '@/lib/studio/org-library-service'
import { snapshotCoverUrl } from './OrgAssetCard'
import { CertifiedShieldIcon, KIND_LABEL, KindIcon, THUMB_PATTERN } from './asset-visuals'

// The admin certification queue: every pending submission with the
// submitter's note and suggested folder. Certify (into a folder, overridable)
// or reject with an optional review note back to the submitter.

export default function CertificationQueueModal({
  pending,
  folders,
  busyId,
  t,
  formatDate,
  onClose,
  onCertify,
  onReject,
}: {
  pending: OrgLibraryItem[]
  folders: OrgFolder[]
  /** Item id currently being reviewed (disables its buttons). */
  busyId: string | null
  t: TFunction
  formatDate: (iso: string) => string
  onClose: () => void
  onCertify: (item: OrgLibraryItem, folderId: string | null) => void
  onReject: (item: OrgLibraryItem, note: string) => void
}) {
  // Per-row folder override (defaults to the submitter's suggestion) and
  // an expandable reject-note editor.
  const [folderById, setFolderById] = useState<Record<string, string>>({})
  const [rejectingId, setRejectingId] = useState<string | null>(null)
  const [rejectNote, setRejectNote] = useState('')

  const folderOptions = [
    { value: 'none', label: t('orgLibrary.submit.noFolder') },
    ...folders.map((f) => ({ value: f.id, label: f.name })),
  ]

  return (
    <Modal open onClose={onClose} maxWidth={640} title={t('orgLibrary.queue.title')} subtitle={t('orgLibrary.queue.subtitle')}>
      <div className="flex flex-col gap-3 px-[22px] py-4">
        {pending.length === 0 ? (
          <div className="rounded-xl p-8 text-center" style={{ border: '1px dashed var(--border)', color: 'var(--text-muted)' }}>
            <p className="m-0">{t('orgLibrary.queue.empty')}</p>
          </div>
        ) : (
          pending.map((item) => {
            const snap = item.snapshot
            const cover = snapshotCoverUrl(snap)
            const busy = busyId === item.id
            const chosenFolder = folderById[item.id] ?? item.folder_id ?? 'none'
            return (
              <div
                key={item.id}
                className="flex flex-col gap-2.5 p-3 rounded-xl"
                style={{ background: 'var(--surface)', border: '1px solid var(--border)' }}
              >
                <div className="flex items-start gap-3">
                  <span className="w-20 h-12 rounded-lg overflow-hidden flex-shrink-0 grid place-items-center" style={{ background: cover ? 'var(--input-bg)' : THUMB_PATTERN }}>
                    {cover ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={cover} alt="" className="w-full h-full object-cover" />
                    ) : (
                      <span style={{ color: 'var(--text-dim)' }}>
                        {snap.type === 'demo' ? <CertifiedShieldIcon size={14} /> : <KindIcon kind={snap.type} />}
                      </span>
                    )}
                  </span>
                  <div className="flex-1 min-w-0">
                    <div className="text-[14px] font-bold truncate">{snap.name}</div>
                    <div className="text-[12px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
                      {snap.type === 'demo' ? t('orgLibrary.card.demo') : t(KIND_LABEL[snap.type])}
                      {' · '}
                      {item.submitter_name ?? '—'}
                      {' · '}
                      {formatDate(item.created_at)}
                    </div>
                    {item.note && (
                      <p className="text-[12.5px] italic mt-1.5 mb-0" style={{ color: 'var(--text-muted)' }}>
                        &ldquo;{item.note}&rdquo;
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                  <div className="w-52">
                    <Select
                      value={chosenFolder}
                      onValueChange={(v) => setFolderById((m) => ({ ...m, [item.id]: v }))}
                      options={folderOptions}
                      ariaLabel={t('orgLibrary.queue.folderLabel')}
                    />
                  </div>
                  <div className="flex-1" />
                  <button
                    onClick={() => { setRejectingId(rejectingId === item.id ? null : item.id); setRejectNote('') }}
                    disabled={busy}
                    className="px-3 py-2 rounded-lg text-[13px] font-bold disabled:opacity-50"
                    style={{ background: 'transparent', color: 'var(--rose)', border: '1px solid var(--border)' }}
                  >
                    {t('orgLibrary.queue.reject')}
                  </button>
                  <button
                    onClick={() => onCertify(item, chosenFolder !== 'none' ? chosenFolder : null)}
                    disabled={busy}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-[13px] font-bold text-white disabled:opacity-50"
                    style={{ background: '#14213D' }}
                  >
                    <CertifiedShieldIcon size={13} />
                    {busy ? '…' : t('orgLibrary.card.certify')}
                  </button>
                </div>

                {rejectingId === item.id && (
                  <div className="flex items-center gap-2">
                    <input
                      value={rejectNote}
                      maxLength={2000}
                      onChange={(e) => setRejectNote(e.target.value)}
                      placeholder={t('orgLibrary.queue.rejectNotePlaceholder')}
                      className="flex-1 text-[13px] px-3 py-2 rounded-lg"
                      style={{ background: 'var(--input-bg)', border: '1.5px solid var(--border)', color: 'var(--text)' }}
                    />
                    <button
                      onClick={() => { onReject(item, rejectNote.trim()); setRejectingId(null) }}
                      disabled={busy}
                      className="px-3 py-2 rounded-lg text-[13px] font-bold text-white disabled:opacity-50"
                      style={{ background: 'var(--rose)' }}
                    >
                      {busy ? '…' : t('orgLibrary.queue.confirmReject')}
                    </button>
                  </div>
                )}
              </div>
            )
          })
        )}
      </div>
    </Modal>
  )
}
