'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import type { User } from '@supabase/supabase-js'
import { supabase } from '@/lib/supabase'
import { detectContentType } from '@/lib/content-type'
import type { HubItem } from '@/lib/studio/hub-types'
import { type DemoListItem, type LibraryAsset } from '@/lib/studio/types'
import { listDemos, shareUrl } from '@/lib/studio/demo-service'
import { createAsset, listAssets } from '@/lib/studio/asset-service'
import Modal from '@/components/ui/Modal'
import { HubIcons as I } from './hub-icons'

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
      thumbnail_url: asset.kind === 'image' ? asset.url : undefined,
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
    onAdd({ title, url: value, content_type: detectContentType(value), source: 'external' })
    setUrl('')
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

  const rows = (list: { key: string; title: string; meta: string; thumb?: string; icon: ReactNode; added: boolean; add: () => void }[]) => (
    <div style={{ marginTop: 6 }}>
      {list.map((row) => (
        <div className="prow" key={row.key}>
          <span className="pthumb">{row.thumb ? <img src={row.thumb} alt="" /> : row.icon}</span>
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
                    thumb: d.cover,
                    icon: I.demo(16),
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
                    thumb: a.kind === 'image' ? a.url : undefined,
                    icon: a.kind === 'video' ? I.video(15) : a.kind === 'slides' ? I.slides(15) : I.link(15),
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
