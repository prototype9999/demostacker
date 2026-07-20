'use client'

import { useEffect, useState } from 'react'
import type { User } from '@supabase/supabase-js'
import { useTranslation } from 'react-i18next'
import { supabase } from '@/lib/supabase'
import { listAssets } from '@/lib/studio/asset-service'
import type { AssetKind, LibraryAsset } from '@/lib/studio/types'
import { assetCoverUrl } from '@/lib/studio/types'
import Modal from '@/components/ui/Modal'

const fmtDuration = (sec: number) => {
  const s = Math.max(0, Math.round(sec))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

/**
 * Pick a saved **image or video** from the user's Library — the media modal's
 * "choose from Library" flow. The element references the same library URL, so
 * nothing is re-uploaded.
 */
export default function LibraryMediaPicker({
  user,
  onPick,
  onClose,
}: {
  user: User
  onPick: (asset: LibraryAsset) => void
  onClose: () => void
}) {
  const { t } = useTranslation()
  const [assets, setAssets] = useState<LibraryAsset[] | null>(null)
  const [filter, setFilter] = useState<'all' | AssetKind>('all')

  useEffect(() => {
    if (!supabase) { setAssets([]); return }
    listAssets(supabase, user)
      .then((all) => setAssets(all.filter((a) => a.kind === 'image' || a.kind === 'video')))
      .catch(() => setAssets([]))
  }, [user])

  const shown = (assets ?? []).filter((a) => filter === 'all' || a.kind === filter)
  const tabs: { key: 'all' | AssetKind; label: string }[] = [
    { key: 'all', label: t('studio.mediaAll') },
    { key: 'image', label: t('studio.mediaImage') },
    { key: 'video', label: t('studio.mediaVideo') },
  ]

  return (
    <Modal open onClose={onClose} title={t('studio.pickMediaTitle')} subtitle={t('studio.pickMediaSub')} maxWidth={640}>
      <div className="flex gap-1 p-1 rounded-md mb-3" style={{ background: 'var(--surface)' }}>
        {tabs.map((tab) => {
          const on = tab.key === filter
          return (
            <button
              key={tab.key}
              onClick={() => setFilter(tab.key)}
              className="flex-1 py-1.5 rounded text-[12px] font-semibold"
              style={{ background: on ? 'var(--panel)' : 'transparent', color: on ? 'var(--text)' : 'var(--text-muted)', boxShadow: on ? 'var(--sh-sm)' : 'none' }}
            >
              {tab.label}
            </button>
          )
        })}
      </div>
      {assets === null ? (
        <p style={{ color: 'var(--text-muted)', fontSize: 13 }}>{t('common.loading')}</p>
      ) : shown.length === 0 ? (
        <div className="rounded-xl p-8 text-center" style={{ border: '1px dashed var(--border)', color: 'var(--text-muted)' }}>
          <p style={{ fontSize: 13.5 }}>{t('studio.pickMediaEmpty')}</p>
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          {shown.map((a) => {
            const cover = assetCoverUrl(a)
            return (
              <button
                key={a.id}
                onClick={() => onPick(a)}
                className="text-left rounded-xl overflow-hidden transition-transform hover:-translate-y-0.5"
                style={{ background: 'var(--panel)', border: '1px solid var(--border)', boxShadow: 'var(--sh-sm)' }}
              >
                <div className="relative" style={{ aspectRatio: '16 / 10', background: 'var(--panel-2)', borderBottom: '1px solid var(--border)' }}>
                  {cover ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={cover} alt={a.name} className="w-full h-full object-cover" draggable={false} />
                  ) : (
                    <div className="w-full h-full grid place-items-center" style={{ color: 'var(--text-dim)' }}>
                      <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                        <rect x="2" y="4" width="20" height="16" rx="2" /><path d="m10 9 5 3-5 3z" />
                      </svg>
                    </div>
                  )}
                  {a.kind === 'video' && a.duration != null && (
                    <span className="absolute bottom-1.5 right-1.5 px-1.5 py-0.5 rounded text-[10px] font-bold text-white tabular-nums" style={{ background: 'rgba(6,10,18,0.7)' }}>
                      {fmtDuration(a.duration)}
                    </span>
                  )}
                </div>
                <div className="px-2.5 py-2">
                  <div className="text-[12.5px] font-bold truncate" style={{ color: 'var(--text)' }}>{a.name}</div>
                </div>
              </button>
            )
          })}
        </div>
      )}
    </Modal>
  )
}
