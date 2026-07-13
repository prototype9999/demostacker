'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { TFunction } from 'i18next'
import type { SupabaseClient, User } from '@supabase/supabase-js'
import type { CollabShare } from '@/lib/studio/collab-service'
import type { DemoListItem, LibraryAsset } from '@/lib/studio/types'
import { errorMessage, shareUrl } from '@/lib/studio/demo-service'
import ItemOverlay from '@/components/studio/hub/ItemOverlay'
import {
  adminAddItem,
  createFolder,
  deleteFolder,
  getOrgLibraryStats,
  isDuplicateOrgItem,
  listOrgFolders,
  listOrgLibraryItems,
  rateItem,
  removeOrgItem,
  requestFolder,
  reviewItem,
  submitForCertification,
  updateFolder,
  withdrawSubmission,
  type OrgFolder,
  type OrgItemStats,
  type OrgLibraryItem,
} from '@/lib/studio/org-library-service'
import { certifiedScore, maxHubCount, pickScoreWindow } from '@/lib/studio/org-library-score'
import OrgBar from './OrgBar'
import FolderGrid from './FolderGrid'
import TopCertifiedSection, { type RankedEntry } from './TopCertifiedSection'
import FolderView from './FolderView'
import SharedWithMeSection from './SharedWithMeSection'
import SubmitCertificationModal, { targetKey, type SubmitSelection, type SubmitMode } from './SubmitCertificationModal'
import CertificationQueueModal from './CertificationQueueModal'
import RequestFolderModal from './RequestFolderModal'
import FolderFormModal from './FolderFormModal'
import AddToHubModal, { orgItemToHubItem } from './AddToHubModal'

// The Org Library — the redesigned Shared assets tab. Owns the org-library
// data (folders / items / stats) and orchestrates the root view (org bar,
// folder grid, top certified), the folder browser, and every modal. The
// legacy person-to-person shares render at the bottom as "Shared with me
// directly".

type View =
  | { kind: 'root' }
  | { kind: 'folder'; folderId: string }
  | { kind: 'certified' } // "See all certified →" virtual browse

const TOP_CERTIFIED_COUNT = 3

export default function SharedAssetsTab({
  client,
  user,
  online,
  organizationId,
  orgName,
  isAdmin,
  canCreate,
  fullName,
  profileTitle,
  demos,
  assets,
  shared,
  busyCopyId,
  openQueueSignal,
  submitPreselect,
  onSubmitPreselectConsumed,
  t,
  formatDate,
  flash,
  onCountChange,
  onShareAsset,
  onPreviewSharedAsset,
  onSaveSharedAsset,
  onCopyDemo,
}: {
  client: SupabaseClient | null
  user: User | null
  online: boolean
  organizationId: string
  orgName: string
  isAdmin: boolean
  canCreate: boolean
  /** Caller's display name/title — denormalized onto submissions for bylines. */
  fullName: string | null
  profileTitle: string | null
  demos: DemoListItem[]
  assets: LibraryAsset[]
  shared: CollabShare[]
  busyCopyId: string | null
  /** Increments when ?view=shared&queue=1 deep-links here (admin bell). */
  openQueueSignal: number
  /** Set when a My-assets / My-demos kebab asked to submit that item. */
  submitPreselect: { asset?: LibraryAsset; demo?: DemoListItem } | null
  onSubmitPreselectConsumed: () => void
  t: TFunction
  formatDate: (iso: string) => string
  flash: (msg: string) => void
  onCountChange: (n: number) => void
  /** Opens the page's ShareDialog with a snapshot-synthesized LibraryAsset. */
  onShareAsset: (asset: LibraryAsset, title: string) => void
  onPreviewSharedAsset: (asset: LibraryAsset) => void
  onSaveSharedAsset: (share: CollabShare) => void
  onCopyDemo: (demoId: string) => void
}) {
  const [folders, setFolders] = useState<OrgFolder[]>([])
  const [items, setItems] = useState<OrgLibraryItem[]>([])
  const [stats, setStats] = useState<Map<string, OrgItemStats>>(new Map())
  const [loading, setLoading] = useState(true)
  const [view, setView] = useState<View>({ kind: 'root' })

  // Modals
  const [queueOpen, setQueueOpen] = useState(false)
  const [requestOpen, setRequestOpen] = useState(false)
  const [folderForm, setFolderForm] = useState<{ folder: OrgFolder | null } | null>(null)
  const [submitModal, setSubmitModal] = useState<{
    mode: SubmitMode
    preselect?: { asset?: LibraryAsset; demo?: DemoListItem }
    presetFolderId?: string | null
  } | null>(null)
  const [addToHub, setAddToHub] = useState<OrgLibraryItem | null>(null)
  const [preview, setPreview] = useState<OrgLibraryItem | null>(null)

  const [modalBusy, setModalBusy] = useState(false)
  const [reviewBusyId, setReviewBusyId] = useState<string | null>(null)

  const loadAll = useCallback(async () => {
    const [f, i, s] = await Promise.all([
      listOrgFolders(client, organizationId),
      listOrgLibraryItems(client, organizationId),
      getOrgLibraryStats(client),
    ])
    setFolders(f)
    setItems(i)
    setStats(s)
    setLoading(false)
  }, [client, organizationId])

  useEffect(() => {
    loadAll()
  }, [loadAll])

  // Deep link / bell → open the admin queue.
  const lastQueueSignal = useRef(0)
  useEffect(() => {
    if (openQueueSignal > lastQueueSignal.current) {
      lastQueueSignal.current = openQueueSignal
      if (isAdmin) setQueueOpen(true)
    }
  }, [openQueueSignal, isAdmin])

  // Kebab on My assets / My demos → open the submit form preselected.
  useEffect(() => {
    if (submitPreselect) {
      setSubmitModal({ mode: 'submit', preselect: submitPreselect })
      onSubmitPreselectConsumed()
    }
  }, [submitPreselect, onSubmitPreselectConsumed])

  // ── Derived data ─────────────────────────────────────────────────────────
  const browsable = useMemo(
    () => items.filter((i) => i.status === 'listed' || i.status === 'certified'),
    [items],
  )
  const pending = useMemo(() => items.filter((i) => i.status === 'pending'), [items])
  const existingByTarget = useMemo(() => {
    const m = new Map<string, OrgLibraryItem>()
    for (const i of items) m.set(targetKey(i), i)
    return m
  }, [items])

  useEffect(() => {
    onCountChange(browsable.length)
  }, [browsable.length, onCountChange])

  const folderCounts = useMemo(() => {
    const m = new Map<string, { items: number; certified: number }>()
    for (const i of browsable) {
      if (!i.folder_id) continue
      const c = m.get(i.folder_id) ?? { items: 0, certified: 0 }
      c.items++
      if (i.status === 'certified') c.certified++
      m.set(i.folder_id, c)
    }
    return m
  }, [browsable])

  const folderNameById = useMemo(() => {
    const m = new Map<string, string>()
    for (const f of folders) m.set(f.id, f.name)
    return m
  }, [folders])

  const statsArr = useMemo(() => Array.from(stats.values()), [stats])
  const orgMaxHubs = useMemo(() => maxHubCount(statsArr), [statsArr])
  const window_ = useMemo(() => pickScoreWindow(statsArr), [statsArr])

  const topCertified: RankedEntry[] = useMemo(() => {
    return browsable
      .filter((i) => i.status === 'certified')
      .map((item) => ({
        item,
        stats: stats.get(item.id),
        score: certifiedScore(stats.get(item.id), orgMaxHubs, window_),
        folderName: item.folder_id ? folderNameById.get(item.folder_id) ?? null : null,
      }))
      .sort((a, b) => (b.score.score ?? -1) - (a.score.score ?? -1) ||
        +new Date(b.item.certified_at ?? b.item.created_at) - +new Date(a.item.certified_at ?? a.item.created_at))
      .slice(0, TOP_CERTIFIED_COUNT)
  }, [browsable, stats, orgMaxHubs, window_, folderNameById])

  // ── Actions ──────────────────────────────────────────────────────────────
  const canRateItem = useCallback(
    (item: OrgLibraryItem) => online && !!user && item.submitted_by !== user.id,
    [online, user],
  )

  const handleRate = useCallback(
    async (item: OrgLibraryItem, stars: number) => {
      if (!client || !user) return
      // Optimistic: fill the caller's stars immediately, then refresh the
      // aggregates quietly in the background.
      setStats((prev) => {
        const next = new Map(prev)
        const cur = next.get(item.id)
        next.set(item.id, {
          itemId: item.id,
          ratingAvg: cur?.ratingAvg ?? stars,
          ratingCount: cur?.ratingCount ?? 1,
          ratingAvgQ: cur?.ratingAvgQ ?? stars,
          ratingCountQ: cur?.ratingCountQ ?? 1,
          hubCount: cur?.hubCount ?? 0,
          completionPct: cur?.completionPct ?? null,
          completionPctQ: cur?.completionPctQ ?? null,
          myRating: stars,
        })
        return next
      })
      try {
        await rateItem(client, user, item.id, organizationId, stars)
        flash(t('orgLibrary.card.ratedToast', { count: stars }))
        getOrgLibraryStats(client).then((s) => { if (s.size > 0) setStats(s) })
      } catch (err) {
        flash(errorMessage(err))
      }
    },
    [client, user, organizationId, flash, t],
  )

  const handleCertify = useCallback(
    async (item: OrgLibraryItem, folderId?: string | null) => {
      if (!client) return
      setReviewBusyId(item.id)
      try {
        const updated = await reviewItem(client, item.id, 'certify', folderId ?? item.folder_id)
        setItems((prev) => prev.map((i) => (i.id === updated.id ? updated : i)))
        flash(t('orgLibrary.queue.certifiedToast', { name: item.snapshot.name }))
      } catch (err) {
        flash(errorMessage(err))
      } finally {
        setReviewBusyId(null)
      }
    },
    [client, flash, t],
  )

  const handleReject = useCallback(
    async (item: OrgLibraryItem, note: string) => {
      if (!client) return
      setReviewBusyId(item.id)
      try {
        const updated = await reviewItem(client, item.id, 'reject', null, note || undefined)
        setItems((prev) => prev.map((i) => (i.id === updated.id ? updated : i)))
        flash(t('orgLibrary.queue.rejectedToast', { name: item.snapshot.name }))
      } catch (err) {
        flash(errorMessage(err))
      } finally {
        setReviewBusyId(null)
      }
    },
    [client, flash, t],
  )

  const handleRemove = useCallback(
    async (item: OrgLibraryItem) => {
      if (!client) return
      if (!confirm(t('orgLibrary.card.removeConfirm', { name: item.snapshot.name }))) return
      try {
        await removeOrgItem(client, item.id)
        setItems((prev) => prev.filter((i) => i.id !== item.id))
      } catch (err) {
        flash(errorMessage(err))
      }
    },
    [client, flash, t],
  )

  const handleSubmit = useCallback(
    async (sel: SubmitSelection) => {
      if (!client || !user) return
      setModalBusy(true)
      const input = {
        organizationId,
        asset: sel.asset,
        demo: sel.demo,
        folderId: sel.folderId,
        note: sel.note,
        submitterName: fullName,
        submitterTitle: profileTitle,
        replaceItemId: sel.replaceItemId,
      }
      try {
        if (submitModal?.mode === 'adminAdd') {
          await adminAddItem(client, user, input, sel.certifyNow)
          flash(t('orgLibrary.submit.addedToast'))
        } else {
          await submitForCertification(client, user, input)
          flash(t('orgLibrary.submit.submittedToast'))
        }
        setSubmitModal(null)
        await loadAll()
      } catch (err) {
        // A duplicate means a row for this item already exists (e.g. a stale
        // list after someone else's action, or a double submit) — say so
        // instead of surfacing the raw unique-constraint error, and refresh.
        if (isDuplicateOrgItem(err)) {
          flash(t('orgLibrary.submit.duplicateToast'))
          await loadAll()
        } else {
          flash(errorMessage(err))
        }
      } finally {
        setModalBusy(false)
      }
    },
    [client, user, organizationId, fullName, profileTitle, submitModal, flash, t, loadAll],
  )

  const handleWithdraw = useCallback(
    async (item: OrgLibraryItem) => {
      if (!client) return
      setModalBusy(true)
      try {
        await withdrawSubmission(client, item.id)
        setItems((prev) => prev.filter((i) => i.id !== item.id))
        flash(t('orgLibrary.submit.withdrawnToast'))
      } catch (err) {
        flash(errorMessage(err))
      } finally {
        setModalBusy(false)
      }
    },
    [client, flash, t],
  )

  const handleCopyDemoLink = useCallback(
    (item: OrgLibraryItem) => {
      if (!item.snapshot.share_token) return
      navigator.clipboard?.writeText(shareUrl(item.snapshot.share_token))
      flash(t('orgLibrary.card.linkCopied'))
    },
    [flash, t],
  )

  const handlePreview = useCallback((item: OrgLibraryItem) => {
    if (item.snapshot.type === 'demo') {
      if (item.snapshot.share_token) window.open(shareUrl(item.snapshot.share_token), '_blank')
      return
    }
    setPreview(item)
  }, [])

  const handleShare = useCallback(
    (item: OrgLibraryItem) => {
      const s = item.snapshot
      if (s.type === 'demo' || !s.url || !item.asset_id) return
      // Synthesize the LibraryAsset shape ShareDialog snapshots — same fields
      // the collab share freezes.
      onShareAsset(
        {
          id: item.asset_id,
          user_id: item.submitted_by,
          name: s.name,
          kind: s.type,
          url: s.url,
          duration: s.duration ?? null,
          size_bytes: s.size_bytes ?? null,
          tags: s.tags ?? [],
          description: s.description ?? null,
          thumb_url: s.thumb_url ?? null,
          created_at: item.created_at,
          updated_at: item.updated_at,
        },
        s.name,
      )
    },
    [onShareAsset],
  )

  // Shared card handler bundle.
  const cardProps = {
    orgMaxHubs,
    isAdmin,
    onPreview: handlePreview,
    onShare: handleShare,
    onAddToHub: (item: OrgLibraryItem) => setAddToHub(item),
    onCertify: isAdmin ? (item: OrgLibraryItem) => handleCertify(item) : undefined,
    onRemove: isAdmin ? handleRemove : undefined,
    onCopyDemoLink: handleCopyDemoLink,
    onRate: handleRate,
    canRateItem,
  }

  // ── Folder actions ───────────────────────────────────────────────────────
  const handleCreateFolder = useCallback(
    async (name: string, description: string) => {
      if (!client || !user) return
      setModalBusy(true)
      try {
        await createFolder(client, user, { organizationId, name, description })
        setFolderForm(null)
        setFolders(await listOrgFolders(client, organizationId))
      } catch (err) {
        flash(errorMessage(err))
      } finally {
        setModalBusy(false)
      }
    },
    [client, user, organizationId, flash],
  )

  const handleSaveFolder = useCallback(
    async (folder: OrgFolder, name: string, description: string) => {
      if (!client) return
      setModalBusy(true)
      try {
        await updateFolder(client, folder.id, { name, description })
        setFolderForm(null)
        setFolders(await listOrgFolders(client, organizationId))
      } catch (err) {
        flash(errorMessage(err))
      } finally {
        setModalBusy(false)
      }
    },
    [client, organizationId, flash],
  )

  const handleDeleteFolder = useCallback(
    async (folder: OrgFolder) => {
      if (!client) return
      if (!confirm(t('orgLibrary.folders.deleteConfirm', { name: folder.name }))) return
      setModalBusy(true)
      try {
        await deleteFolder(client, folder.id)
        setFolderForm(null)
        setView({ kind: 'root' })
        setFolders((prev) => prev.filter((f) => f.id !== folder.id))
      } catch (err) {
        flash(errorMessage(err))
      } finally {
        setModalBusy(false)
      }
    },
    [client, flash, t],
  )

  const handleRequestFolder = useCallback(
    async (name: string, reason: string) => {
      if (!client) return
      setModalBusy(true)
      try {
        await requestFolder(client, { name, reason })
        setRequestOpen(false)
        flash(t('orgLibrary.request.sentToast'))
      } catch (err) {
        flash(errorMessage(err))
      } finally {
        setModalBusy(false)
      }
    },
    [client, flash, t],
  )

  // ── Render ───────────────────────────────────────────────────────────────
  if (loading) {
    return <p style={{ color: 'var(--text-muted)' }}>{t('common.loading')}</p>
  }

  const activeFolder = view.kind === 'folder' ? folders.find((f) => f.id === view.folderId) ?? null : null

  return (
    <div>
      {view.kind === 'root' ? (
        <>
          <OrgBar
            orgName={orgName}
            isAdmin={isAdmin}
            canSubmit={canCreate}
            pendingCount={pending.length}
            t={t}
            onOpenQueue={() => setQueueOpen(true)}
            onNewFolder={() => setFolderForm({ folder: null })}
            onSubmitContent={() => setSubmitModal({ mode: 'submit' })}
            onRequestFolder={() => setRequestOpen(true)}
          />
          <FolderGrid
            folders={folders}
            counts={folderCounts}
            isAdmin={isAdmin}
            t={t}
            onOpen={(f) => setView({ kind: 'folder', folderId: f.id })}
            onNewFolder={() => setFolderForm({ folder: null })}
          />
          <TopCertifiedSection
            entries={topCertified}
            t={t}
            onSeeAll={() => setView({ kind: 'certified' })}
            cardProps={cardProps}
          />
          {shared.length > 0 && (
            <section className="mt-8">
              <div className="flex items-baseline gap-3 mb-3.5">
                <h2 className="text-[17px] font-extrabold tracking-tight m-0">{t('orgLibrary.sharedWithMe.title')}</h2>
                <span className="text-[12.5px]" style={{ color: 'var(--text-dim)' }}>{t('orgLibrary.sharedWithMe.subtitle')}</span>
              </div>
              <SharedWithMeSection
                shared={shared}
                busyCopyId={busyCopyId}
                online={online}
                t={t}
                formatDate={formatDate}
                onPreview={onPreviewSharedAsset}
                onSaveAsset={onSaveSharedAsset}
                onCopyDemo={onCopyDemo}
              />
            </section>
          )}
        </>
      ) : (
        <FolderView
          folder={activeFolder}
          certifiedOnly={view.kind === 'certified'}
          items={
            view.kind === 'certified'
              ? browsable
              : browsable.filter((i) => i.folder_id === (activeFolder?.id ?? ''))
          }
          stats={stats}
          orgMaxHubs={orgMaxHubs}
          window={window_}
          isAdmin={isAdmin}
          t={t}
          onBack={() => setView({ kind: 'root' })}
          onManageFolder={(f) => setFolderForm({ folder: f })}
          onAddContent={
            isAdmin
              ? () => setSubmitModal({ mode: 'adminAdd', presetFolderId: activeFolder?.id ?? null })
              : undefined
          }
          cardProps={cardProps}
        />
      )}

      {/* ── Modals / overlays ── */}
      {queueOpen && (
        <CertificationQueueModal
          pending={pending}
          folders={folders}
          busyId={reviewBusyId}
          t={t}
          formatDate={formatDate}
          onClose={() => setQueueOpen(false)}
          onCertify={(item, folderId) => handleCertify(item, folderId)}
          onReject={handleReject}
        />
      )}
      {submitModal && (
        <SubmitCertificationModal
          mode={submitModal.mode}
          demos={demos}
          assets={assets}
          folders={folders}
          existing={existingByTarget}
          preselect={submitModal.preselect}
          presetFolderId={submitModal.presetFolderId}
          busy={modalBusy}
          t={t}
          onClose={() => setSubmitModal(null)}
          onSubmit={handleSubmit}
          onWithdraw={handleWithdraw}
        />
      )}
      {requestOpen && (
        <RequestFolderModal busy={modalBusy} t={t} onClose={() => setRequestOpen(false)} onSubmit={handleRequestFolder} />
      )}
      {folderForm && (
        <FolderFormModal
          folder={folderForm.folder}
          itemCount={folderForm.folder ? folderCounts.get(folderForm.folder.id)?.items ?? 0 : 0}
          busy={modalBusy}
          t={t}
          onClose={() => setFolderForm(null)}
          onCreate={handleCreateFolder}
          onSave={handleSaveFolder}
          onDelete={handleDeleteFolder}
        />
      )}
      {addToHub && user && (
        <AddToHubModal
          client={client}
          user={user}
          item={addToHub}
          t={t}
          onClose={() => setAddToHub(null)}
          onAdded={(hub) => {
            setAddToHub(null)
            flash(t('orgLibrary.card.addedToHubToast', { hub: hub.name }))
            getOrgLibraryStats(client).then((s) => { if (s.size > 0) setStats(s) })
          }}
          onError={(err) => flash(errorMessage(err))}
        />
      )}
      {preview && (
        <ItemOverlay
          item={{ ...orgItemToHubItem(preview), id: preview.id }}
          onClose={() => setPreview(null)}
        />
      )}
    </div>
  )
}
