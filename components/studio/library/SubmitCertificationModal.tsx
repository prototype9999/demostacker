'use client'

import { useMemo, useState } from 'react'
import type { TFunction } from 'i18next'
import Modal from '@/components/ui/Modal'
import Select from '@/components/ui/Select'
import type { DemoListItem, LibraryAsset } from '@/lib/studio/types'
import { assetCoverUrl } from '@/lib/studio/types'
import type { OrgFolder, OrgLibraryItem } from '@/lib/studio/org-library-service'
import { CertifiedShieldIcon, KIND_LABEL, KindIcon, THUMB_PATTERN } from './asset-visuals'

// The quick certification form. Creator mode ('submit'): pick one of your own
// published demos or library assets, suggest a folder, add a note → lands in
// the admin queue. Admin mode ('adminAdd', the folder view's "Add content"):
// same picker but the item lists immediately, optionally certified on the
// spot. Content someone else owns can't be added directly (RLS) — it arrives
// through the queue.

export type SubmitMode = 'submit' | 'adminAdd'
type PickTab = 'demos' | 'assets'

export interface SubmitSelection {
  asset?: LibraryAsset
  demo?: DemoListItem
  folderId: string | null
  note: string
  certifyNow: boolean
  /** The picked item's old REJECTED row — cleared so resubmission can insert. */
  replaceItemId?: string
}

/** Org-library row lookup key per source item. */
export const targetKey = (t: { asset_id?: string | null; demo_id?: string | null }) =>
  t.asset_id ? `asset:${t.asset_id}` : `demo:${t.demo_id}`

export default function SubmitCertificationModal({
  mode,
  demos,
  assets,
  folders,
  existing,
  preselect,
  presetFolderId,
  busy,
  t,
  onClose,
  onSubmit,
  onWithdraw,
}: {
  mode: SubmitMode
  /** The caller's own demos/assets (already loaded by the library page). */
  demos: DemoListItem[]
  assets: LibraryAsset[]
  folders: OrgFolder[]
  /** Existing org rows keyed by targetKey() — drives per-row status. */
  existing: Map<string, OrgLibraryItem>
  /** Opening from a card kebab preselects that item. */
  preselect?: { asset?: LibraryAsset; demo?: DemoListItem }
  /** Admin "Add content" from a folder presets the destination. */
  presetFolderId?: string | null
  busy: boolean
  t: TFunction
  onClose: () => void
  onSubmit: (sel: SubmitSelection) => void
  onWithdraw: (item: OrgLibraryItem) => void
}) {
  const publishedDemos = useMemo(() => demos.filter((d) => d.status === 'published'), [demos])
  const [tab, setTab] = useState<PickTab>(preselect?.asset ? 'assets' : 'demos')
  const [query, setQuery] = useState('')
  const [picked, setPicked] = useState<{ asset?: LibraryAsset; demo?: DemoListItem } | null>(
    preselect ?? null,
  )
  const [folderId, setFolderId] = useState<string>(presetFolderId ?? '')
  const [note, setNote] = useState('')
  const [certifyNow, setCertifyNow] = useState(mode === 'adminAdd')

  const q = query.trim().toLowerCase()
  const visibleDemos = q ? publishedDemos.filter((d) => d.title.toLowerCase().includes(q)) : publishedDemos
  const visibleAssets = q ? assets.filter((a) => a.name.toLowerCase().includes(q)) : assets

  const pickedKey = picked
    ? targetKey({ asset_id: picked.asset?.id ?? null, demo_id: picked.demo?.id ?? null })
    : null
  const pickedExisting = pickedKey ? existing.get(pickedKey) : undefined
  const blocked =
    pickedExisting && (pickedExisting.status === 'listed' || pickedExisting.status === 'certified')
  const pendingRow = pickedExisting?.status === 'pending' ? pickedExisting : undefined
  const rejectedRow = pickedExisting?.status === 'rejected' ? pickedExisting : undefined

  const statusLabel = (item: OrgLibraryItem | undefined): string | null => {
    if (!item) return null
    if (item.status === 'pending') return t('orgLibrary.submit.statusPending')
    if (item.status === 'rejected') return t('orgLibrary.submit.statusRejected')
    return t('orgLibrary.submit.statusInLibrary')
  }

  const rowStyle = (selected: boolean): React.CSSProperties => ({
    background: selected ? 'var(--primary-soft)' : 'var(--surface)',
    border: `1.5px solid ${selected ? 'var(--primary-border)' : 'var(--border)'}`,
  })

  const canConfirm = !!picked && !blocked && !pendingRow && !busy

  return (
    <Modal
      open
      onClose={onClose}
      maxWidth={560}
      title={mode === 'submit' ? t('orgLibrary.submit.title') : t('orgLibrary.folders.addContent')}
      subtitle={mode === 'submit' ? t('orgLibrary.submit.subtitle') : t('orgLibrary.submit.adminSubtitle')}
    >
      <div className="flex flex-col gap-3.5 px-[22px] py-4">
        {/* Picker tabs + search */}
        <div className="flex items-center gap-2">
          <div className="inline-flex gap-0.5 p-1 rounded-full" style={{ background: 'var(--surface)', border: '1px solid var(--border)' }}>
            {(['demos', 'assets'] as PickTab[]).map((k) => (
              <button
                key={k}
                onClick={() => setTab(k)}
                className="text-[12.5px] font-semibold px-3 py-1.5 rounded-full"
                style={{ color: tab === k ? '#fff' : 'var(--text-muted)', background: tab === k ? '#FA7A05' : 'transparent' }}
              >
                {k === 'demos' ? t('library.tabDemos') : t('library.tabAssets')}
              </button>
            ))}
          </div>
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t('orgLibrary.submit.searchPlaceholder')}
            className="flex-1 text-[13px] px-3 py-2 rounded-lg"
            style={{ background: 'var(--input-bg)', border: '1.5px solid var(--border)', color: 'var(--text)' }}
          />
        </div>

        {/* Rows */}
        <div className="flex flex-col gap-1.5 overflow-y-auto" style={{ maxHeight: 240 }}>
          {tab === 'demos' &&
            (visibleDemos.length === 0 ? (
              <p className="text-[13px] py-4 text-center" style={{ color: 'var(--text-muted)' }}>
                {t('orgLibrary.submit.noDemos')}
              </p>
            ) : (
              visibleDemos.map((d) => {
                const row = existing.get(targetKey({ demo_id: d.id }))
                const selected = picked?.demo?.id === d.id
                return (
                  <button
                    key={d.id}
                    onClick={() => setPicked({ demo: d })}
                    className="flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-left"
                    style={rowStyle(selected)}
                  >
                    <span className="w-14 h-9 rounded-md overflow-hidden flex-shrink-0" style={{ background: d.cover ? 'var(--input-bg)' : THUMB_PATTERN }}>
                      {d.cover && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={d.cover} alt="" className="w-full h-full object-cover" />
                      )}
                    </span>
                    <span className="flex-1 min-w-0">
                      <span className="block text-[13.5px] font-bold truncate">{d.title}</span>
                      <span className="block text-[11.5px]" style={{ color: 'var(--text-dim)' }}>
                        {t('studio.stepCount', { count: d.stepCount })}
                      </span>
                    </span>
                    {row && (
                      <span className="text-[11px] font-bold px-2 py-0.5 rounded-full flex-shrink-0" style={{ background: 'var(--surface-hover)', color: 'var(--text-muted)' }}>
                        {statusLabel(row)}
                      </span>
                    )}
                  </button>
                )
              })
            ))}
          {tab === 'assets' &&
            (visibleAssets.length === 0 ? (
              <p className="text-[13px] py-4 text-center" style={{ color: 'var(--text-muted)' }}>
                {t('orgLibrary.submit.noAssets')}
              </p>
            ) : (
              visibleAssets.map((a) => {
                const row = existing.get(targetKey({ asset_id: a.id }))
                const selected = picked?.asset?.id === a.id
                const cover = assetCoverUrl(a)
                return (
                  <button
                    key={a.id}
                    onClick={() => setPicked({ asset: a })}
                    className="flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-left"
                    style={rowStyle(selected)}
                  >
                    <span className="w-14 h-9 rounded-md overflow-hidden flex-shrink-0 grid place-items-center" style={{ background: cover ? 'var(--input-bg)' : THUMB_PATTERN }}>
                      {cover ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={cover} alt="" className="w-full h-full object-cover" />
                      ) : (
                        <span style={{ color: 'var(--text-dim)' }}><KindIcon kind={a.kind} /></span>
                      )}
                    </span>
                    <span className="flex-1 min-w-0">
                      <span className="block text-[13.5px] font-bold truncate">{a.name}</span>
                      <span className="block text-[11.5px]" style={{ color: 'var(--text-dim)' }}>{t(KIND_LABEL[a.kind])}</span>
                    </span>
                    {row && (
                      <span className="text-[11px] font-bold px-2 py-0.5 rounded-full flex-shrink-0" style={{ background: 'var(--surface-hover)', color: 'var(--text-muted)' }}>
                        {statusLabel(row)}
                      </span>
                    )}
                  </button>
                )
              })
            ))}
        </div>

        {/* Selection status callouts */}
        {blocked && (
          <p className="text-[12.5px] m-0" style={{ color: 'var(--text-muted)' }}>
            {t('orgLibrary.submit.alreadyInLibrary')}
          </p>
        )}
        {pendingRow && (
          <div className="flex items-center gap-2 text-[12.5px]" style={{ color: 'var(--text-muted)' }}>
            <span>{t('orgLibrary.submit.alreadyPending')}</span>
            <button
              onClick={() => onWithdraw(pendingRow)}
              disabled={busy}
              className="font-bold bg-transparent border-0 cursor-pointer p-0 disabled:opacity-50"
              style={{ color: 'var(--rose)' }}
            >
              {t('orgLibrary.submit.withdraw')}
            </button>
          </div>
        )}
        {rejectedRow && (
          <p className="text-[12.5px] m-0" style={{ color: 'var(--text-muted)' }}>
            {t('orgLibrary.submit.wasRejected')}
            {rejectedRow.review_note ? ` — “${rejectedRow.review_note}”` : ''}
          </p>
        )}

        {/* Folder + note */}
        <label className="flex flex-col gap-1.5 text-[12.5px] font-bold" style={{ color: 'var(--text-muted)' }}>
          {mode === 'submit' ? t('orgLibrary.submit.suggestFolder') : t('orgLibrary.submit.targetFolder')}
          <Select
            value={folderId}
            onValueChange={setFolderId}
            options={[
              { value: 'none', label: t('orgLibrary.submit.noFolder') },
              ...folders.map((f) => ({ value: f.id, label: f.name })),
            ]}
            placeholder={t('orgLibrary.submit.noFolder')}
            ariaLabel={t('orgLibrary.submit.suggestFolder')}
          />
        </label>
        <label className="flex flex-col gap-1.5 text-[12.5px] font-bold" style={{ color: 'var(--text-muted)' }}>
          {t('orgLibrary.submit.noteLabel')}
          <textarea
            value={note}
            maxLength={2000}
            onChange={(e) => setNote(e.target.value)}
            placeholder={t('orgLibrary.submit.notePlaceholder')}
            className="text-[13px] px-3 py-2 rounded-lg"
            style={{ background: 'var(--input-bg)', border: '1.5px solid var(--border)', color: 'var(--text)', minHeight: 60, resize: 'vertical' }}
          />
        </label>

        {mode === 'adminAdd' && (
          <label className="flex items-center gap-2 text-[13px] font-semibold cursor-pointer">
            <input type="checkbox" checked={certifyNow} onChange={(e) => setCertifyNow(e.target.checked)} />
            <span className="inline-flex items-center gap-1.5">
              <CertifiedShieldIcon size={13} />
              {t('orgLibrary.submit.certifyNow')}
            </span>
          </label>
        )}

        <div className="flex items-center justify-end gap-2 pt-1">
          <button
            onClick={onClose}
            className="px-3.5 py-2 rounded-lg text-[13px] font-bold"
            style={{ background: 'var(--surface)', color: 'var(--text)', border: '1px solid var(--border)' }}
          >
            {t('library.cancel')}
          </button>
          <button
            onClick={() =>
              picked &&
              onSubmit({
                asset: picked.asset,
                demo: picked.demo,
                folderId: folderId && folderId !== 'none' ? folderId : null,
                note,
                certifyNow: mode === 'adminAdd' && certifyNow,
                replaceItemId: rejectedRow?.id,
              })
            }
            disabled={!canConfirm}
            className="px-3.5 py-2 rounded-lg text-[13px] font-bold text-white disabled:opacity-50"
            style={{ background: '#FA7A05' }}
          >
            {busy
              ? '…'
              : mode !== 'submit'
                ? t('orgLibrary.submit.addCta')
                : rejectedRow
                  ? t('orgLibrary.submit.resubmitCta')
                  : t('orgLibrary.submit.submitCta')}
          </button>
        </div>
      </div>
    </Modal>
  )
}
