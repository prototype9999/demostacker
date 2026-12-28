'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { User } from '@supabase/supabase-js'
import { supabase } from '@/lib/supabase'
import { detectContentType } from '@/lib/content-type'
import type { HubItem } from '@/lib/studio/hub-types'
import { type CoverItem, isVideoUrl, itemThumbUrl } from '@/lib/studio/item-thumb'
import { type DemoListItem, type LibraryAsset, assetCoverUrl } from '@/lib/studio/types'
import { errorMessage, listDemos, shareUrl } from '@/lib/studio/demo-service'
import { MAX_UPLOAD_BYTES, MAX_UPLOAD_MB, createAsset, listAssets } from '@/lib/studio/asset-service'
import { type OrgFolder, type OrgLibraryItem, listOrgFolders, listOrgLibraryItems } from '@/lib/studio/org-library-service'
import { useOrg } from '@/lib/org-context'
import { orgItemToHubItem } from '@/components/studio/library/AddToHubModal'
import Link from 'next/link'
import Modal from '@/components/ui/Modal'
import { HubIcons as I } from './hub-icons'
import ItemCover from './ItemCover'

type PickTab = 'certified' | 'demos' | 'library' | 'external'

export type NewHubItem = Omit<HubItem, 'id'>

/**
 * "Add content" picker — pull in the user's published interactive demos, team
 * library assets, or anything with a link (plus direct file upload). Rows show
 * an Added state when the hub already contains the entry.
 *
 * With `pickUrl` set the same modal runs in link mode: rows resolve to a URL
 * (for CTA buttons) instead of adding a hub item, keeping every tab available.
 */
export default function AddContentPicker({
  user,
  existing = [],
  itemCount = 0,
  onAdd,
  pickUrl,
  title,
  subtitle,
  topicName,
  onClose,
}: {
  user: User | null
  existing?: HubItem[]
  itemCount?: number
  onAdd?: (item: NewHubItem) => void
  /** Link mode — called with the picked entry's URL instead of onAdd. */
  pickUrl?: (url: string) => void
  /** Override the modal header copy (e.g. attaching to a Q&A answer). */
  title?: string
  subtitle?: string
  /** Topic that will receive uploaded or picked items. */
  topicName?: string | null
  onClose: () => void
}) {
  const { t } = useTranslation()
  const { organization, hasFeature } = useOrg()
  // Certified tab only exists for orgs with the org-library feature.
  const certOn = !!organization && hasFeature('orgLibrary')
  const [tab, setTab] = useState<PickTab>(certOn ? 'certified' : 'demos')
  const [demos, setDemos] = useState<DemoListItem[]>([])
  const [assets, setAssets] = useState<LibraryAsset[]>([])
  const [orgFolders, setOrgFolders] = useState<OrgFolder[]>([])
  const [orgItems, setOrgItems] = useState<OrgLibraryItem[]>([])
  const [certFolderId, setCertFolderId] = useState<string | null>(null)
  const [certQuery, setCertQuery] = useState('')
  const [demoQuery, setDemoQuery] = useState('')
  const [assetQuery, setAssetQuery] = useState('')
  const [url, setUrl] = useState('')
  // Video|Website choice for extensionless links; null = follow isVideoUrl.
  const [linkKind, setLinkKind] = useState<'video' | 'embed' | null>(null)
  const [upload, setUpload] = useState<{ current: number; total: number } | null>(null)
  const [uploadErrors, setUploadErrors] = useState<string[]>([])
  const [dragOver, setDragOver] = useState(false)
  const fileInput = useRef<HTMLInputElement | null>(null)

  useEffect(() => {
    if (!supabase || !user) return
    listDemos(supabase, user).then((rows) => setDemos(rows.filter((d) => d.status === 'published'))).catch(() => {})
    listAssets(supabase, user).then(setAssets).catch(() => {})
  }, [user])

  useEffect(() => {
    if (!supabase || !user || !certOn) return
    listOrgFolders(supabase, organization?.id).then(setOrgFolders).catch(() => {})
    listOrgLibraryItems(supabase, organization?.id).then(setOrgItems).catch(() => {})
  }, [user, certOn, organization?.id])

  const inHub = (probe: { url?: string; demo_id?: string; library_asset_id?: string }) =>
    existing.some(
      (it) =>
        (probe.demo_id && it.demo_id === probe.demo_id) ||
        (probe.library_asset_id && it.library_asset_id === probe.library_asset_id) ||
        (probe.url && it.url === probe.url),
    )

  const certified = useMemo(() => orgItems.filter((i) => i.status === 'certified'), [orgItems])

  const certCounts = useMemo(() => {
    const m = new Map<string, number>()
    for (const i of certified) if (i.folder_id) m.set(i.folder_id, (m.get(i.folder_id) ?? 0) + 1)
    return m
  }, [certified])

  // Folders with nothing certified are dead ends in a compact picker — hide them.
  const certFolders = useMemo(
    () => orgFolders.filter((f) => (certCounts.get(f.id) ?? 0) > 0),
    [orgFolders, certCounts],
  )

  const unfiledCertified = useMemo(() => certified.filter((i) => !i.folder_id), [certified])

  const folderNameById = useMemo(() => new Map(orgFolders.map((f) => [f.id, f.name])), [orgFolders])

  // Search flattens across all folders; null = no active query (browse mode).
  const certMatches = useMemo(() => {
    const q = certQuery.trim().toLowerCase()
    if (!q) return null
    return certified.filter((i) => {
      const s = i.snapshot
      return (
        s.name.toLowerCase().includes(q) ||
        (s.description ?? '').toLowerCase().includes(q) ||
        (s.tags ?? []).some((tag) => tag.toLowerCase().includes(q)) ||
        (i.submitter_name ?? '').toLowerCase().includes(q)
      )
    })
  }, [certified, certQuery])

  const visibleDemos = useMemo(() => {
    const q = demoQuery.trim().toLowerCase()
    return q ? demos.filter((d) => d.title.toLowerCase().includes(q)) : demos
  }, [demos, demoQuery])

  const visibleAssets = useMemo(() => {
    const q = assetQuery.trim().toLowerCase()
    return q ? assets.filter((a) => a.name.toLowerCase().includes(q)) : assets
  }, [assets, assetQuery])

  const addCertified = (item: OrgLibraryItem) => {
    const probe = orgItemToHubItem(item)
    if (pickUrl) return pickUrl(probe.url)
    if (inHub(probe)) return
    onAdd?.(probe)
  }

  // Certified rows render from the frozen snapshot only — members can't read
  // the underlying asset/demo rows (RLS).
  const certRow = (i: OrgLibraryItem, showFolder = false) => {
    const probe = orgItemToHubItem(i)
    const folderName = showFolder && i.folder_id ? folderNameById.get(i.folder_id) : undefined
    const kind = t(`contentHub.kind.${i.snapshot.type}`)
    return {
      key: i.id,
      title: i.snapshot.name,
      meta: folderName ? `${kind} · ${folderName}` : kind,
      cover: { url: probe.url, content_type: probe.content_type, thumbnail_url: probe.thumbnail_url, source: probe.source } as CoverItem,
      added: inHub(probe),
      add: () => addCertified(i),
    }
  }

  const addDemo = (demo: DemoListItem) => {
    if (pickUrl) return pickUrl(shareUrl(demo.share_token))
    if (inHub({ demo_id: demo.id })) return
    onAdd?.({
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
    if (pickUrl) return pickUrl(asset.url)
    if (inHub({ url: asset.url })) return
    onAdd?.({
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
    if (pickUrl) {
      pickUrl(value)
      return
    }
    if (inHub({ url: value })) return
    // File extensions win (image/pdf/slides); otherwise the user's Video|Website
    // choice, defaulting to known-video-host detection so plain sites embed.
    const ext = detectContentType(value)
    const extIsFile = ext === 'image' || ext === 'pdf' || ext === 'slides'
    const content_type = extIsFile ? ext : linkKind ?? (isVideoUrl(value) ? 'video' : 'embed')
    onAdd?.({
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

  // Upload picked/dropped files one at a time into the Library, adding each to
  // the hub as it lands. Oversized files are refused up front with the limit in
  // the message; a server failure names the file and the real error instead of
  // a generic retry line. Link mode resolves to one URL, so it takes one file.
  const handleFiles = async (list: FileList | File[] | null | undefined) => {
    if (!supabase || !user) return
    const files = Array.from(list ?? [])
    const queue = pickUrl ? files.slice(0, 1) : files
    if (queue.length === 0) return
    setUploadErrors([])
    const errors: string[] = []
    for (let i = 0; i < queue.length; i++) {
      const file = queue[i]
      setUpload({ current: i + 1, total: queue.length })
      if (file.size > MAX_UPLOAD_BYTES) {
        errors.push(t('contentHub.picker.fileTooLarge', { name: file.name, max: MAX_UPLOAD_MB }))
        continue
      }
      try {
        const asset = await createAsset(supabase, user, file)
        setAssets((prev) => [asset, ...prev])
        addAsset(asset)
      } catch (e) {
        errors.push(t('contentHub.picker.fileFailed', { name: file.name, message: errorMessage(e) }))
      }
    }
    setUpload(null)
    setUploadErrors(errors)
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
          <button className={`padd ${!pickUrl && row.added ? 'done' : ''}`} onClick={row.add} disabled={!pickUrl && row.added}>
            {pickUrl ? t('contentHub.editor.ctaAssetSelect') : row.added ? t('contentHub.picker.added') : t('contentHub.picker.add')}
          </button>
        </div>
      ))}
    </div>
  )

  return (
    <Modal
      open
      onClose={onClose}
      maxWidth={620}
      title={title ?? t(pickUrl ? 'contentHub.editor.ctaAssetTitle' : 'contentHub.picker.title')}
      subtitle={subtitle ?? (topicName
        ? t('contentHub.picker.topicTarget', { topic: topicName })
        : t(pickUrl ? 'contentHub.editor.ctaAssetSubtitle' : 'contentHub.picker.subtitle'))}
    >
      <div className="hub-app">
        <div className="shrtabs">
          {certOn && (
            <button className={`shrtab ${tab === 'certified' ? 'on' : ''}`} onClick={() => setTab('certified')}>
              {I.shield()}
              {t('contentHub.picker.tabCertified')}
            </button>
          )}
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
          {tab === 'certified' && certOn && (
            <>
              <label className="urlfield">
                {I.search(15)}
                <input value={certQuery} onChange={(e) => setCertQuery(e.target.value)} placeholder={t('contentHub.picker.searchCertified')} />
              </label>
              {certMatches ? (
                certMatches.length === 0 ? (
                  <p className="edhint" style={{ padding: '18px 4px' }}>{t('contentHub.picker.certNoMatches')}</p>
                ) : (
                  rows(certMatches.map((i) => certRow(i, true)))
                )
              ) : certFolderId ? (
                <>
                  <button className="certback" onClick={() => setCertFolderId(null)}>
                    {I.chevronLeft(14)}
                    {t('contentHub.picker.allFolders')}
                    <span className="sep">›</span>
                    {folderNameById.get(certFolderId)}
                  </button>
                  {rows(certified.filter((i) => i.folder_id === certFolderId).map((i) => certRow(i)))}
                </>
              ) : certified.length === 0 ? (
                <p className="edhint" style={{ padding: '18px 4px' }}>{t('contentHub.picker.noCertified')}</p>
              ) : (
                <>
                  <div style={{ marginTop: 6 }}>
                    {certFolders.map((f) => (
                      <button className="prow" key={f.id} onClick={() => setCertFolderId(f.id)}>
                        <span className="pthumb">{I.folder(18)}</span>
                        <div className="pn2">
                          <div className="n">{f.name}</div>
                          <div className="m">{t('contentHub.picker.certFolderMeta', { count: certCounts.get(f.id) ?? 0 })}</div>
                        </div>
                        <span style={{ color: 'var(--text-dim)', display: 'inline-flex', flexShrink: 0 }}>{I.chevronRight(16)}</span>
                      </button>
                    ))}
                  </div>
                  {unfiledCertified.length > 0 && (
                    <>
                      {certFolders.length > 0 && (
                        <div style={{ marginTop: 12, fontSize: 11.5, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em', color: 'var(--text-dim)' }}>
                          {t('contentHub.picker.certUnfiled')}
                        </div>
                      )}
                      {rows(unfiledCertified.map((i) => certRow(i)))}
                    </>
                  )}
                </>
              )}
            </>
          )}

          {tab === 'demos' && (
            <>
              <label className="urlfield">
                {I.search(15)}
                <input value={demoQuery} onChange={(e) => setDemoQuery(e.target.value)} placeholder={t('contentHub.picker.searchDemos')} />
              </label>
              {visibleDemos.length === 0 ? (
                <p className="edhint" style={{ padding: '18px 4px' }}>
                  {t('contentHub.picker.noDemos')}{' '}
                  <Link href="/studio/demos/">{t('contentHub.picker.noDemosLink')}</Link>
                </p>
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
                <button className="padd" onClick={addLink}>
                  {t(pickUrl ? 'contentHub.editor.ctaAssetSelect' : 'contentHub.picker.addLink')}
                </button>
              </div>
              {(() => {
                // Video|Website only matters when creating a hub item — a CTA
                // href has no content type.
                if (pickUrl) return null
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
                  handleFiles(e.dataTransfer.files)
                }}
              >
                {I.upload()}
                <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--text)' }}>
                  {upload
                    ? t('library.uploading', { current: upload.current, total: upload.total })
                    : t('contentHub.picker.dropTitle')}
                </div>
                <div style={{ fontSize: 12, ...(uploadErrors.length > 0 ? { color: 'var(--coral)', fontWeight: 600 } : {}) }}>
                  {uploadErrors.length > 0 ? uploadErrors.join(' · ') : t('contentHub.picker.dropFormats')}
                </div>
              </div>
              <input
                ref={fileInput}
                type="file"
                multiple={!pickUrl}
                accept="video/*,application/pdf,image/*,.ppt,.pptx"
                style={{ display: 'none' }}
                onChange={(e) => {
                  handleFiles(e.target.files)
                  e.target.value = ''
                }}
              />
            </>
          )}
        </div>

        <div className="mfoot">
          {!pickUrl && (
            <span style={{ fontSize: 12.5, color: 'var(--text-muted)', fontWeight: 600 }}>
              {t('contentHub.picker.itemsInHub', { count: itemCount })}
            </span>
          )}
          <div className="f1" />
          <button className="btn btnp" onClick={onClose}>{t('contentHub.picker.done')}</button>
        </div>
      </div>
    </Modal>
  )
}
