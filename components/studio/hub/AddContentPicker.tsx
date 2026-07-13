'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { User } from '@supabase/supabase-js'
import { supabase } from '@/lib/supabase'
import { detectContentType } from '@/lib/content-type'
import type { HubItem } from '@/lib/studio/hub-types'
import { type CoverItem, isVideoUrl, itemThumbUrl } from '@/lib/studio/item-thumb'
import { type DemoListItem, type LibraryAsset, assetCoverUrl } from '@/lib/studio/types'
import { listDemos, shareUrl } from '@/lib/studio/demo-service'
import { createAsset, listAssets } from '@/lib/studio/asset-service'
import Modal from '@/components/ui/Modal'
import { HubIcons as I } from './hub-icons'
import ItemCover from './ItemCover'

type PickTab = 'demos' | 'library' | 'external'

export type NewHubItem = Omit<HubItem, 'id'>

/**
 * "Add content" picker — pull in the user's published interactive demos, team
 * library assets, or anything with a link (plus direct file upload). Rows show
 * an Added state when the hub already contains the entry.
 */
export default function AddContentPicker({
  user,
  existing,
  itemCount,
  onAdd,
  onClose,
}: {
  user: User | null
  existing: HubItem[]
  itemCount: number
  onAdd: (item: NewHubItem) => void
  onClose: () => void
}) {
  const { t } = useTranslation()
  const [tab, setTab] = useState<PickTab>('demos')
  const [demos, setDemos] = useState<DemoListItem[]>([])
  const [assets, setAssets] = useState<LibraryAsset[]>([])
  const [demoQuery, setDemoQuery] = useState('')
  const [assetQuery, setAssetQuery] = useState('')
  const [url, setUrl] = useState('')
  // Video|Website choice for extensionless links; null = follow isVideoUrl.
  const [linkKind, setLinkKind] = useState<'video' | 'embed' | null>(null)
  const [uploading, setUploading] = useState(false)
  const [uploadError, setUploadError] = useState(false)
  const [dragOver, setDragOver] = useState(false)
  const fileInput = useRef<HTMLInputElement | null>(null)

  useEffect(() => {
    if (!supabase || !user) return
    listDemos(supabase, user).then((rows) => setDemos(rows.filter((d) => d.status === 'published'))).catch(() => {})
    listAssets(supabase, user).then(setAssets).catch(() => {})
  }, [user])

  const inHub = (probe: { url?: string; demo_id?: string }) =>
    existing.some((it) => (probe.demo_id && it.demo_id === probe.demo_id) || (probe.url && it.url === probe.url))

  const visibleDemos = useMemo(() => {
    const q = demoQuery.trim().toLowerCase()
    return q ? demos.filter((d) => d.title.toLowerCase().includes(q)) : demos
  }, [demos, demoQuery])

  const visibleAssets = useMemo(() => {
    const q = assetQuery.trim().toLowerCase()
    return q ? assets.filter((a) => a.name.toLowerCase().includes(q)) : assets
  }, [assets, assetQuery])

  const addDemo = (demo: DemoListItem) => {
    if (inHub({ demo_id: demo.id })) return
    onAdd({
      title: demo.title,
      url: shareUrl(demo.share_token),
      content_type: 'embed',
      source: 'demo',
      demo_id: demo.id,
      meta: t('contentHub.picker.demoMeta', { count: demo.stepCount }),
      thumbnail_url: demo.cover,
    })
  }

  const addAsset = (asset: LibraryAsset) => {
    if (inHub({ url: asset.url })) return
    onAdd({
      title: asset.name,
      url: asset.url,
      content_type: asset.kind,
      source: 'library',
      library_asset_id: asset.id,
      thumbnail_url: assetCoverUrl(asset) ?? undefined,
    })
  }

  const addLink = () => {
    const value = url.trim()
    if (!value) return
    let title = value
    try {
      title = new URL(value).hostname.replace(/^www\./, '')
    } catch {
      return
    }
    if (inHub({ url: value })) return
    // File extensions win (image/pdf/slides); otherwise the user's Video|Website
    // choice, defaulting to known-video-host detection so plain sites embed.
    const ext = detectContentType(value)
    const extIsFile = ext === 'image' || ext === 'pdf' || ext === 'slides'
    const content_type = extIsFile ? ext : linkKind ?? (isVideoUrl(value) ? 'video' : 'embed')
    onAdd({
      title,
      url: value,
      content_type,
      source: 'external',
      // Derive a YouTube/Vimeo poster now so frozen share snapshots, booth
      // exports and analytics carry it too (viewers can't re-derive covers).
      thumbnail_url: itemThumbUrl({ url: value, content_type }) ?? undefined,
    })
    setUrl('')
    setLinkKind(null)
  }

  const handleFiles = async (file: File | undefined) => {
    if (!file || !supabase || !user) return
    setUploading(true)
    setUploadError(false)
    try {
      const asset = await createAsset(supabase, user, file)
      setAssets((prev) => [asset, ...prev])
      addAsset(asset)
    } catch {
      setUploadError(true)
    } finally {
      setUploading(false)
    }
  }

  const rows = (list: { key: string; title: string; meta: string; cover: CoverItem; added: boolean; add: () => void }[]) => (
    <div style={{ marginTop: 6 }}>
      {list.map((row) => (
        <div className="prow" key={row.key}>
          <span className="pthumb"><ItemCover item={row.cover} iconSize={15} /></span>
          <div className="pn2">
            <div className="n">{row.title}</div>
            <div className="m">{row.meta}</div>
          </div>
          <button className={`padd ${row.added ? 'done' : ''}`} onClick={row.add} disabled={row.added}>
            {row.added ? t('contentHub.picker.added') : t('contentHub.picker.add')}
          </button>
        </div>
      ))}
    </div>
  )

  return (
    <Modal open onClose={onClose} maxWidth={620} title={t('contentHub.picker.title')} subtitle={t('contentHub.picker.subtitle')}>
      <div className="hub-app">
        <div className="shrtabs">
          <button className={`shrtab ${tab === 'demos' ? 'on' : ''}`} onClick={() => setTab('demos')}>
            {I.demo()}
            {t('contentHub.picker.tabDemos')}
          </button>
          <button className={`shrtab ${tab === 'library' ? 'on' : ''}`} onClick={() => setTab('library')}>
            {I.library()}
            {t('contentHub.picker.tabLibrary')}
          </button>
          <button className={`shrtab ${tab === 'external' ? 'on' : ''}`} onClick={() => setTab('external')}>
            {I.globe()}
            {t('contentHub.picker.tabExternal')}
          </button>
        </div>

        <div style={{ padding: '16px 0 4px', minHeight: 230 }}>
          {tab === 'demos' && (
            <>
              <label className="urlfield">
                {I.search(15)}
                <input value={demoQuery} onChange={(e) => setDemoQuery(e.target.value)} placeholder={t('contentHub.picker.searchDemos')} />
              </label>
              {visibleDemos.length === 0 ? (
                <p className="edhint" style={{ padding: '18px 4px' }}>{t('contentHub.picker.noDemos')}</p>
              ) : (
                rows(
                  visibleDemos.map((d) => ({
                    key: d.id,
                    title: d.title,
                    meta: t('contentHub.picker.demoMeta', { count: d.stepCount }),
                    cover: { thumbnail_url: d.cover, content_type: 'embed', source: 'demo' } as CoverItem,
                    added: inHub({ demo_id: d.id }),
                    add: () => addDemo(d),
                  })),
                )
              )}
            </>
          )}

          {tab === 'library' && (
            <>
              <label className="urlfield">
                {I.search(15)}
                <input value={assetQuery} onChange={(e) => setAssetQuery(e.target.value)} placeholder={t('contentHub.picker.searchLibrary')} />
              </label>
              {visibleAssets.length === 0 ? (
                <p className="edhint" style={{ padding: '18px 4px' }}>{t('contentHub.picker.noAssets')}</p>
              ) : (
                rows(
                  visibleAssets.map((a) => ({
                    key: a.id,
                    title: a.name,
                    meta: t(`contentHub.kind.${a.kind}`),
                    cover: { url: a.url, content_type: a.kind, thumbnail_url: assetCoverUrl(a) ?? undefined } as CoverItem,
                    added: inHub({ url: a.url }),
                    add: () => addAsset(a),
                  })),
                )
              )}
            </>
          )}

          {tab === 'external' && (
            <>
              <div className="urlfield">
                {I.link2()}
                <input
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter') addLink() }}
                  placeholder={t('contentHub.picker.pasteLink')}
                />
                <button className="padd" onClick={addLink}>{t('contentHub.picker.addLink')}</button>
              </div>
              {(() => {
                const value = url.trim()
                if (!value) return null
                const ext = detectContentType(value)
                if (ext === 'image' || ext === 'pdf' || ext === 'slides') return null
                const sel = linkKind ?? (isVideoUrl(value) ? 'video' : 'embed')
                return (
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 10 }}>
                    <div className="pvseg">
                      <button className={`mode ${sel === 'video' ? 'on' : ''}`} onClick={() => setLinkKind('video')}>
                        {t('contentHub.kind.video')}
                      </button>
                      <button className={`mode ${sel === 'embed' ? 'on' : ''}`} onClick={() => setLinkKind('embed')}>
                        {t('contentHub.kind.website')}
                      </button>
                    </div>
                  </div>
                )
              })()}
              <div
                className={`updrop ${dragOver ? 'dragover' : ''}`}
                onClick={() => fileInput.current?.click()}
                onDragOver={(e) => { e.preventDefault(); setDragOver(true) }}
                onDragLeave={() => setDragOver(false)}
                onDrop={(e) => {
                  e.preventDefault()
                  setDragOver(false)
                  handleFiles(e.dataTransfer.files?.[0])
                }}
              >
                {I.upload()}
                <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--text)' }}>
                  {uploading ? t('contentHub.picker.uploading') : t('contentHub.picker.dropTitle')}
                </div>
                <div style={{ fontSize: 12 }}>
                  {uploadError ? t('contentHub.picker.uploadFailed') : t('contentHub.picker.dropFormats')}
                </div>
              </div>
              <input
                ref={fileInput}
                type="file"
                accept="video/*,application/pdf,image/*,.ppt,.pptx"
                style={{ display: 'none' }}
                onChange={(e) => {
                  handleFiles(e.target.files?.[0])
                  e.target.value = ''
                }}
              />
            </>
          )}
        </div>

        <div className="mfoot">
          <span style={{ fontSize: 12.5, color: 'var(--text-muted)', fontWeight: 600 }}>
            {t('contentHub.picker.itemsInHub', { count: itemCount })}
          </span>
          <div className="f1" />
          <button className="btn btnp" onClick={onClose}>{t('contentHub.picker.done')}</button>
        </div>
      </div>
    </Modal>
  )
}
