'use client'

import { useEffect, useState } from 'react'
import type { User } from '@supabase/supabase-js'
import { useTranslation } from 'react-i18next'
import { supabase } from '@/lib/supabase'
import { listAssets } from '@/lib/studio/asset-service'
import type { LibraryAsset } from '@/lib/studio/types'
import Modal from '@/components/ui/Modal'

/**
 * Pick a saved **image** from the user's Library. Used to add a still-image step
 * in the Standard editor and to set intro/outro logo/hero images without
 * re-uploading — the demo references the same library URL.
 */
export default function LibraryImagePicker({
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

  useEffect(() => {
    if (!supabase) { setAssets([]); return }
    listAssets(supabase, user)
      .then((all) => setAssets(all.filter((a) => a.kind === 'image')))
      .catch(() => setAssets([]))
  }, [user])

  return (
    <Modal open onClose={onClose} title={t('studio.pickImageTitle')} subtitle={t('studio.pickImageSub')} maxWidth={640}>
      {assets === null ? (
        <p style={{ color: 'var(--text-muted)', fontSize: 13 }}>{t('common.loading')}</p>
      ) : assets.length === 0 ? (
        <div className="rounded-xl p-8 text-center" style={{ border: '1px dashed var(--border)', color: 'var(--text-muted)' }}>
          <p style={{ fontSize: 13.5 }}>{t('studio.pickImageEmpty')}</p>
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          {assets.map((a) => (
            <button
              key={a.id}
              onClick={() => onPick(a)}
              className="text-left rounded-xl overflow-hidden transition-transform hover:-translate-y-0.5"
              style={{ background: 'var(--panel)', border: '1px solid var(--border)', boxShadow: 'var(--sh-sm)' }}
            >
              <div className="relative" style={{ aspectRatio: '16 / 10', background: 'var(--panel-2)', borderBottom: '1px solid var(--border)' }}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={a.url} alt={a.name} className="w-full h-full object-cover" draggable={false} />
              </div>
              <div className="px-2.5 py-2">
                <div className="text-[12.5px] font-bold truncate" style={{ color: 'var(--text)' }}>{a.name}</div>
              </div>
            </button>
          ))}
        </div>
      )}
    </Modal>
  )
}
