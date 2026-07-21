'use client'

import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { User } from '@supabase/supabase-js'
import { supabase } from '@/lib/supabase'
import { type LibraryAsset, assetCoverUrl } from '@/lib/studio/types'
import { listAssets } from '@/lib/studio/asset-service'
import type { CoverItem } from '@/lib/studio/item-thumb'
import Modal from '@/components/ui/Modal'
import { HubIcons as I } from '../hub-icons'
import ItemCover from '../ItemCover'

/**
 * Compact picker for the CTA link menu: choose a library asset and point the
 * button's href at its public URL. Unlike AddContentPicker this adds no hub
 * item — it only resolves an asset to a link target.
 */
export default function CtaLinkAssetPicker({
  user,
  onPick,
  onClose,
}: {
  user: User | null
  onPick: (url: string) => void
  onClose: () => void
}) {
  const { t } = useTranslation()
  const [assets, setAssets] = useState<LibraryAsset[]>([])
  const [query, setQuery] = useState('')

  useEffect(() => {
    if (!supabase || !user) return
    listAssets(supabase, user).then(setAssets).catch(() => {})
  }, [user])

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase()
    return q ? assets.filter((a) => a.name.toLowerCase().includes(q)) : assets
  }, [assets, query])

  return (
    <Modal open onClose={onClose} maxWidth={520} title={t('contentHub.editor.ctaAssetTitle')} subtitle={t('contentHub.editor.ctaAssetSubtitle')}>
      <div className="hub-app">
        <label className="urlfield">
          {I.search(15)}
          <input autoFocus value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t('contentHub.picker.searchLibrary')} />
        </label>
        {visible.length === 0 ? (
          <p className="edhint" style={{ padding: '18px 4px' }}>{t('contentHub.editor.ctaAssetEmpty')}</p>
        ) : (
          <div style={{ marginTop: 6 }}>
            {visible.map((a) => (
              <button className="prow" key={a.id} onClick={() => onPick(a.url)}>
                <span className="pthumb">
                  <ItemCover
                    item={{ url: a.url, content_type: a.kind, thumbnail_url: assetCoverUrl(a) ?? undefined } as CoverItem}
                    iconSize={15}
                  />
                </span>
                <div className="pn2">
                  <div className="n">{a.name}</div>
                  <div className="m">{t(`contentHub.kind.${a.kind}`)}</div>
                </div>
                <span style={{ color: 'var(--text-dim)', display: 'inline-flex', flexShrink: 0 }}>{I.chevronRight(16)}</span>
              </button>
            ))}
          </div>
        )}
      </div>
    </Modal>
  )
}
