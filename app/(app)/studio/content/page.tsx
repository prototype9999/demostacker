'use client'

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { useTranslation } from 'react-i18next'
import type { User } from '@supabase/supabase-js'
import { supabase } from '@/lib/supabase'
import { safeHttpUrl } from '@/lib/safe-url'
import { loadConfig } from '@/lib/config-service'
import { boothUrl } from '@/lib/event-url'
import { useOrg } from '@/lib/org-context'
import type { Hub } from '@/lib/studio/hub-types'
import { hubItemCount, toDemoEvent, toHubSnapshot } from '@/lib/studio/hub-types'
import {
  type HubEngagement,
  createHub,
  deleteHub,
  duplicateHub,
  getHubEngagement,
  importLegacyStacks,
  listHubsSharedWithMe,
  listOrgHubs,
  listOwnHubs,
  setHubArchived,
  setHubStatus,
  syncHubToBoothConfig,
  updateHub,
} from '@/lib/studio/hub-service'
import { type OrgMemberFull, listOrgMembers } from '@/lib/studio/team-service'
import type { CollabShare } from '@/lib/studio/collab-service'
import type { HubLayout } from '@/lib/studio/hub-types'
import type { MenuItem } from '@/components/ui/Menu'
import ShareDialog, { type ShareDialogTarget } from '@/components/share/ShareDialog'
import HubsList, { type HubRow, type HubTab } from '@/components/studio/hub/HubsList'
import LayoutSelectorModal from '@/components/studio/hub/LayoutSelectorModal'
import HubEditor, { type EditorSeg } from '@/components/studio/hub/HubEditor'
import CollectionPreview from '@/components/studio/hub/CollectionPreview'
import StackPreview from '@/components/studio/hub/StackPreview'
import UsbBundleModal from '@/components/studio/hub/UsbBundleModal'

// Content Hub — replaces the Content Stack tab. One route, three screens
// driven by the query string (static-export friendly, like /studio/edit?id=):
//   /studio/content                                → hubs list
//   /studio/content?hub=<id>&screen=editor[&seg=…] → hub editor
//   /studio/content?hub=<id>&screen=preview[&mode] → buyer-facing preview

// Saved Guided|Booth stack-preview toggle. Preview always opens with this
// preference (default: guided) — booth-enabled stacks no longer force booth mode.
const PREVIEW_MODE_KEY = 'demostacker.stackPreviewMode'

export default function ContentHubPage() {
  return (
    <Suspense fallback={null}>
      <ContentHubInner />
    </Suspense>
  )
}

function ContentHubInner() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const { t } = useTranslation()
  const { organization, fullName } = useOrg()

  const [user, setUser] = useState<User | null>(null)
  const [calendarUrl, setCalendarUrl] = useState<string | null>(null)
  const [authLoading, setAuthLoading] = useState(true)
  const [loading, setLoading] = useState(true)
  const [ownHubs, setOwnHubs] = useState<Hub[]>([])
  const [orgHubs, setOrgHubs] = useState<Hub[]>([])
  const [sharedRows, setSharedRows] = useState<{ hub: Hub; share: CollabShare }[]>([])
  const [engagement, setEngagement] = useState<Map<string, HubEngagement>>(new Map())
  const [roster, setRoster] = useState<OrgMemberFull[]>([])
  const [tab, setTab] = useState<HubTab>('my')
  const [createOpen, setCreateOpen] = useState(false)
  const [createBusy, setCreateBusy] = useState(false)
  const [shareDialog, setShareDialog] = useState<{
    target: ShareDialogTarget
    initialTab: 'colleagues' | 'external'
    meta?: string
    savedNote?: boolean
  } | null>(null)
  const [usbHub, setUsbHub] = useState<Hub | null>(null)
  const [toastMsg, setToastMsg] = useState('')
  // Which event the booth player currently shows (user_configs.activeEventId) —
  // the single "live on the booth" pointer surfaced on the hub tiles.
  const [boothEventId, setBoothEventId] = useState<string | null>(null)
  const importedRef = useRef(false)

  const toast = useCallback((msg: string) => {
    setToastMsg(msg)
    setTimeout(() => setToastMsg(''), 2600)
  }, [])

  // URL-driven screen state
  const hubId = searchParams.get('hub')
  const screen = searchParams.get('screen')
  const previewMode = searchParams.get('mode') === 'booth' ? 'booth' : 'guided'
  const rawSeg = searchParams.get('seg')
  const segParam: EditorSeg | null =
    rawSeg === 'template' || rawSeg === 'brand' || rawSeg === 'content' ? rawSeg : null
  const editorSeg: EditorSeg = segParam ?? 'template'

  const goto = useCallback(
    (params: Record<string, string> | null, opts?: { scroll?: boolean }) => {
      if (!params) {
        router.replace('/studio/content')
        return
      }
      const qs = new URLSearchParams(params).toString()
      router.replace(`/studio/content?${qs}`, opts)
    },
    [router],
  )

  // Carrying `seg` through the preview URL lets "Edit" bring the user back to
  // the tab they left, not a hardcoded default.
  const gotoPreview = useCallback(
    (hub: Hub, seg?: EditorSeg) => {
      let saved: string | null = null
      try {
        saved = window.localStorage.getItem(PREVIEW_MODE_KEY)
      } catch {}
      goto({
        hub: hub.id,
        screen: 'preview',
        ...(seg ? { seg } : {}),
        ...(hub.layout === 'stack' && saved === 'booth' ? { mode: 'booth' } : {}),
      })
    },
    [goto],
  )

  const setPreviewMode = useCallback(
    (hub: Hub, m: 'guided' | 'booth') => {
      try {
        window.localStorage.setItem(PREVIEW_MODE_KEY, m)
      } catch {}
      goto({
        hub: hub.id,
        screen: 'preview',
        ...(segParam ? { seg: segParam } : {}),
        ...(m === 'booth' ? { mode: 'booth' } : {}),
      })
    },
    [goto, segParam],
  )

  // Auth (same pattern as the page this replaces).
  useEffect(() => {
    if (!supabase) {
      setAuthLoading(false)
      return
    }
    supabase.auth.getUser().then(({ data: { user } }) => {
      if (!user) {
        router.push('/login?redirect=/studio/content')
      } else {
        setUser(user)
        setAuthLoading(false)
      }
    })
  }, [router])

  // The creator's "Meet me" link (Account → Meet me), offered as a CTA target.
  useEffect(() => {
    if (!supabase || !user) return
    let cancelled = false
    supabase
      .from('profiles')
      .select('calendar_link')
      .eq('id', user.id)
      .single()
      .then(({ data }) => {
        if (!cancelled) setCalendarUrl(safeHttpUrl(data?.calendar_link))
      })
    return () => {
      cancelled = true
    }
  }, [user])

  // Load hubs + one-time legacy import (read-only on user_configs).
  useEffect(() => {
    if (authLoading) return
    let cancelled = false
    ;(async () => {
      try {
        let hubs = await listOwnHubs(supabase, user)
        try {
          const config = await loadConfig(supabase, user)
          if (!cancelled) setBoothEventId(config.activeEventId || null)
          if (!importedRef.current) {
            importedRef.current = true
            const imported = await importLegacyStacks(supabase, user, config, hubs)
            if (imported.length > 0) {
              hubs = [...imported, ...hubs]
              toast(t('contentHub.import.importedToast', { count: imported.length }))
            }
          }
        } catch {
          // booth pointer / import are best-effort; the list still renders
        }
        if (cancelled) return
        setOwnHubs(hubs)
        setLoading(false)
        const orgId = organization?.id ?? null
        const [org, shared, members, engage] = await Promise.all([
          listOrgHubs(supabase, user, orgId),
          listHubsSharedWithMe(supabase, user, orgId ?? undefined),
          listOrgMembers(supabase),
          getHubEngagement(supabase, user, hubs.map((h) => h.id)),
        ])
        if (cancelled) return
        setOrgHubs(org)
        setSharedRows(shared)
        setRoster(members)
        setEngagement(engage)
      } catch {
        if (!cancelled) setLoading(false)
      }
    })()
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authLoading, user, organization?.id])

  const ownerName = useCallback(
    (hub: Hub): string => {
      if (user && hub.user_id === user.id) return fullName || user.email || t('contentHub.list.you')
      const member = roster.find((m) => m.id === hub.user_id)
      return member?.full_name || member?.email || t('contentHub.list.teammate')
    },
    [user, fullName, roster, t],
  )

  const allHubs = useMemo(() => {
    const map = new Map<string, Hub>()
    for (const h of [...ownHubs, ...orgHubs, ...sharedRows.map((r) => r.hub)]) map.set(h.id, h)
    return map
  }, [ownHubs, orgHubs, sharedRows])

  // Offline mode (no Supabase) has no auth — every local hub is the user's own.
  const ownsHub = useCallback(
    (hub: Hub) => (user ? hub.user_id === user.id : !supabase),
    [user],
  )

  const activeHub = hubId ? allHubs.get(hubId) ?? null : null
  const isOwn = !!(activeHub && ownsHub(activeHub))

  /** Keep list state in sync with editor autosaves / row actions. */
  const patchLocal = useCallback((id: string, patch: Partial<Hub>) => {
    const apply = (hubs: Hub[]) => hubs.map((h) => (h.id === id ? { ...h, ...patch } : h))
    setOwnHubs(apply)
    setOrgHubs(apply)
    setSharedRows((rows) => rows.map((r) => (r.hub.id === id ? { ...r, hub: { ...r.hub, ...patch } } : r)))
  }, [])

  /** Re-pull one hub's engagement (views/leads/share link) after sharing changes. */
  const refreshEngagement = useCallback(
    async (hubId: string) => {
      if (!user) return
      const fresh = await getHubEngagement(supabase, user, [hubId])
      setEngagement((prev) => {
        const next = new Map(prev)
        next.set(hubId, fresh.get(hubId) ?? { views: 0, leads: 0, shareId: null })
        return next
      })
    },
    [user],
  )

  const openShare = useCallback(
    (hub: Hub, initialTab: 'colleagues' | 'external' = 'colleagues', savedNote = false) => {
      const topics = hub.content?.topics?.length ?? 0
      setShareDialog({
        target: { kind: 'hub', hub, title: hub.name },
        initialTab,
        meta: t('contentHub.share.meta', { topics, items: hubItemCount(hub) }),
        savedNote,
      })
    },
    [t],
  )

  const togglePublish = useCallback(
    async (hub: Hub) => {
      const next = hub.status === 'live' ? 'draft' : 'live'
      patchLocal(hub.id, { status: next })
      try {
        await setHubStatus(supabase, user, hub.id, next)
      } catch {
        patchLocal(hub.id, { status: hub.status })
      }
    },
    [user, patchLocal],
  )

  const openBooth = useCallback(
    async (hub: Hub) => {
      // Persist first, then navigate — the /hub player reads the saved config.
      const tabWin = window.open('about:blank', '_blank')
      try {
        await syncHubToBoothConfig(supabase, user, hub)
        setBoothEventId(toDemoEvent(hub).id)
        const url = boothUrl(window.location.origin, toDemoEvent(hub))
        if (tabWin) tabWin.location.href = url
        else window.open(url, '_blank', 'noopener')
      } catch {
        tabWin?.close()
        toast(t('contentHub.list.boothError'))
      }
    },
    [user, toast, t],
  )

  /** Make this hub THE stack the booth shows (only one is active at a time). */
  const setLiveOnBooth = useCallback(
    async (hub: Hub) => {
      try {
        await syncHubToBoothConfig(supabase, user, hub)
        setBoothEventId(toDemoEvent(hub).id)
        toast(t('contentHub.list.onBoothToast', { name: hub.name }))
      } catch {
        toast(t('contentHub.list.boothError'))
      }
    },
    [user, toast, t],
  )

  const duplicate = useCallback(
    async (hub: Hub) => {
      try {
        const copy = await duplicateHub(supabase, user, hub, t('content.copyOf', { name: hub.name }))
        setOwnHubs((hubs) => [copy, ...hubs])
        setTab('my')
        toast(t('contentHub.list.duplicatedToast'))
      } catch {
        toast(t('contentHub.list.actionError'))
      }
    },
    [user, t, toast],
  )

  const archive = useCallback(
    async (hub: Hub, archived: boolean) => {
      patchLocal(hub.id, { archived_at: archived ? new Date().toISOString() : null })
      try {
        await setHubArchived(supabase, user, hub.id, archived)
      } catch {
        patchLocal(hub.id, { archived_at: hub.archived_at })
      }
    },
    [user, patchLocal],
  )

  const remove = useCallback(
    async (hub: Hub) => {
      if (!window.confirm(t('contentHub.list.deleteConfirm', { name: hub.name }))) return
      try {
        await deleteHub(supabase, user, hub.id)
        setOwnHubs((hubs) => hubs.filter((h) => h.id !== hub.id))
      } catch {
        toast(t('contentHub.list.actionError'))
      }
    },
    [user, t, toast],
  )

  const buildActions = useCallback(
    (row: HubRow) => {
      const hub = row.hub
      const mine = ownsHub(hub)
      const archived = !!hub.archived_at
      const onBooth = toDemoEvent(hub).id === boothEventId
      const menuItems: MenuItem[] = []
      if (mine && !archived) {
        menuItems.push({ label: t('contentHub.list.kebabDuplicate'), onSelect: () => duplicate(hub) })
        if (hub.booth_enabled && !onBooth) menuItems.push({ label: t('contentHub.list.kebabSetBooth'), onSelect: () => setLiveOnBooth(hub) })
        if (hub.booth_enabled) menuItems.push({ label: t('contentHub.list.kebabOpenBooth'), onSelect: () => openBooth(hub) })
        if (hub.layout === 'stack') menuItems.push({ label: t('contentHub.list.kebabUsb'), onSelect: () => setUsbHub(hub) })
        menuItems.push({ label: t('contentHub.list.kebabArchive'), onSelect: () => archive(hub, true) })
        menuItems.push({ label: t('contentHub.list.kebabDelete'), danger: true, onSelect: () => remove(hub) })
      } else if (mine && archived) {
        menuItems.push({ label: t('contentHub.list.kebabRestore'), onSelect: () => archive(hub, false) })
        menuItems.push({ label: t('contentHub.list.kebabDelete'), danger: true, onSelect: () => remove(hub) })
      } else {
        menuItems.push({ label: t('contentHub.list.duplicateToMine'), onSelect: () => duplicate(hub) })
      }
      const shareId = engagement.get(hub.id)?.shareId ?? null
      return {
        onEdit: () => goto({ hub: hub.id, screen: 'editor' }),
        onPreview: () => gotoPreview(hub),
        onShare: () => openShare(hub),
        onTogglePublish: () => togglePublish(hub),
        onOpenBooth: hub.booth_enabled ? () => openBooth(hub) : undefined,
        onAnalytics: shareId ? () => router.push(`/studio/analytics?share=${shareId}`) : undefined,
        menuItems,
      }
    },
    [ownsHub, t, duplicate, openBooth, setLiveOnBooth, boothEventId, archive, remove, goto, gotoPreview, openShare, togglePublish, engagement, router],
  )

  const onCreateContinue = useCallback(
    async (layout: HubLayout, booth: boolean) => {
      setCreateBusy(true)
      try {
        const hub = await createHub(supabase, user, {
          name: t('contentHub.create.defaultName'),
          layout,
          boothEnabled: booth,
          organizationId: organization?.id ?? null,
        })
        setOwnHubs((hubs) => [hub, ...hubs])
        setCreateOpen(false)
        goto({ hub: hub.id, screen: 'editor' })
      } catch {
        toast(t('contentHub.list.actionError'))
      } finally {
        setCreateBusy(false)
      }
    },
    [user, organization?.id, t, goto, toast],
  )

  // ── Render ──────────────────────────────────────────────────────────────────

  if (authLoading || loading) {
    return (
      <div className="hub-app" style={{ minHeight: '100%', display: 'grid', placeItems: 'center', background: 'var(--bg)' }}>
        <div style={{ color: 'var(--text-muted)' }}>{authLoading ? t('common.checkingAuth') : t('common.loading')}</div>
      </div>
    )
  }

  let body: React.ReactNode

  if (activeHub && screen === 'editor' && isOwn) {
    body = (
      <HubEditor
        key={activeHub.id}
        hub={activeHub}
        user={user}
        calendarUrl={calendarUrl}
        initialSeg={editorSeg}
        onSave={async (patch) => {
          await updateHub(supabase, user, activeHub.id, patch)
          patchLocal(activeHub.id, { ...patch, updated_at: new Date().toISOString() })
        }}
        onExit={() => goto(null)}
        onPreview={(seg) => gotoPreview(activeHub, seg)}
        onSegChange={(s) => goto({ hub: activeHub.id, screen: 'editor', seg: s }, { scroll: false })}
        onSaveShare={() => openShare(activeHub, 'external', true)}
      />
    )
  } else if (activeHub && screen === 'preview') {
    body =
      activeHub.layout === 'collection' ? (
        <CollectionPreview
          hub={activeHub}
          canEdit={isOwn}
          onBack={() => goto(null)}
          onEditBranding={() => goto({ hub: activeHub.id, screen: 'editor', seg: segParam ?? 'brand' })}
          onSaveShare={() => openShare(activeHub, 'external', true)}
        />
      ) : (
        <StackPreview
          hub={activeHub}
          mode={previewMode}
          canEdit={isOwn}
          presenterName={ownerName(activeHub)}
          onMode={(m) => setPreviewMode(activeHub, m)}
          onBack={() => goto(null)}
          onEdit={() => goto({ hub: activeHub.id, screen: 'editor', seg: segParam ?? 'content' })}
          onSaveShare={() => openShare(activeHub, 'external', true)}
        />
      )
  } else {
    const active = ownHubs.filter((h) => !h.archived_at)
    const archived = ownHubs.filter((h) => !!h.archived_at)
    const rows: HubRow[] =
      tab === 'my'
        ? active.map((hub) => ({ hub, ownerName: ownerName(hub), onBooth: toDemoEvent(hub).id === boothEventId }))
        : tab === 'team'
          ? orgHubs.map((hub) => ({ hub, ownerName: ownerName(hub), readOnly: true }))
          : tab === 'shared'
            ? sharedRows.map(({ hub }) => ({ hub, ownerName: ownerName(hub), readOnly: true, sharedBadge: true, timeMode: 'shared' as const }))
            : archived.map((hub) => ({ hub, ownerName: ownerName(hub), readOnly: true, timeMode: 'archived' as const }))
    body = (
      <HubsList
        tab={tab}
        onTab={setTab}
        rows={rows}
        counts={{ my: active.length, team: orgHubs.length, shared: sharedRows.length, archived: archived.length }}
        engagement={engagement}
        onCreate={() => setCreateOpen(true)}
        buildActions={buildActions}
      />
    )
  }

  return (
    <div className="hub-app page">
      {body}
      {createOpen && <LayoutSelectorModal busy={createBusy} onClose={() => setCreateOpen(false)} onContinue={onCreateContinue} />}
      {shareDialog && user && (
        <ShareDialog
          target={shareDialog.target}
          user={user}
          initialTab={shareDialog.initialTab}
          meta={shareDialog.meta}
          savedNote={shareDialog.savedNote}
          onClose={() => {
            const target = shareDialog.target
            setShareDialog(null)
            if (target.kind === 'hub') refreshEngagement(target.hub.id)
          }}
          onSent={(count) => toast(t('contentHub.share.sentToast', { count }))}
        />
      )}
      {usbHub && user && (
        <UsbBundleModal
          hub={usbHub}
          user={user}
          onSynced={() => setBoothEventId(toDemoEvent(usbHub).id)}
          onClose={() => setUsbHub(null)}
        />
      )}
      {toastMsg && <div className="htoast">{toastMsg}</div>}
    </div>
  )
}
