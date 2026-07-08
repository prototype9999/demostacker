'use client'

import { useEffect, useState } from 'react'
import type { User } from '@supabase/supabase-js'
import { useTranslation } from 'react-i18next'
import { supabase } from '@/lib/supabase'
import { listAssets } from '@/lib/studio/asset-service'
import { type LibraryAsset, assetCoverUrl } from '@/lib/studio/types'
import Modal from '@/components/ui/Modal'

const THUMB_PATTERN = 'repeating-linear-gradient(135deg, var(--surface-hover) 0 9px, var(--input-bg) 9px 18px)'

function fmtDuration(sec?: number | null): string {
  if (!sec || sec <= 0) return ''
  const m = Math.floor(sec / 60)
  const s = Math.floor(sec % 60)
  return `${m}:${s.toString().padStart(2, '0')}`
}

/**
 * Pick a saved **video** from the user's Library to add as a Video Mix source.
 * The demo will reference the same library URL (no re-upload); the parent turns
 * the chosen asset into a DemoAsset and appends it to `demo.assets`.
 */
export default function LibrarySourcePicker({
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
      .then((all) => setAssets(all.filter((a) => a.kind === 'video')))
      .catch(() => setAssets([]))
  }, [user])

  return (
    <Modal open onClose={onClose} title={t('studio.vmPickLibraryTitle')} subtitle={t('studio.vmPickLibrarySub')} maxWidth={640}>
      {assets === null ? (
        <p style={{ color: 'var(--text-muted)', fontSize: 13 }}>{t('common.loading')}</p>
      ) : assets.length === 0 ? (
        <div className="rounded-xl p-8 text-center" style={{ border: '1px dashed var(--border)', color: 'var(--text-muted)' }}>
          <p style={{ fontSize: 13.5 }}>{t('studio.vmPickLibraryEmpty')}</p>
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
              <div className="relative overflow-hidden" style={{ aspectRatio: '16 / 10', background: THUMB_PATTERN, borderBottom: '1px solid var(--border)' }}>
                {assetCoverUrl(a) && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={assetCoverUrl(a)!} alt="" loading="lazy" className="absolute inset-0 w-full h-full object-cover" />
                )}
                <span className="absolute inline-flex items-center gap-1 text-[11px] font-bold px-2 py-1 rounded-full" style={{ top: 8, left: 8, background: 'var(--panel)', color: 'var(--primary-ink)', boxShadow: 'var(--sh-sm)' }}>
                  <svg width="11" height="11" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z" /></svg>
                  {t('library.kindVideo')}
                </span>
                {a.duration ? (
                  <span className="absolute text-[11px] font-bold text-white px-1.5 py-0.5 rounded" style={{ bottom: 8, right: 8, background: 'rgba(20,33,61,.78)', fontFamily: 'var(--font-mono)' }}>
                    {fmtDuration(a.duration)}
                  </span>
                ) : null}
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
