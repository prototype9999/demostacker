'use client'

import { useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { supabase } from '@/lib/supabase'
import LandingScreen from '@/components/LandingScreen'
import MosaicCalculator from '@/components/MosaicCalculator'
import type { HubItem, HubSnapshot } from '@/lib/studio/hub-types'
import { flattenItems, flattenQaAssets, flattenQaItems } from '@/lib/studio/hub-types'
import { logShareEvent } from '@/lib/studio/share-service'
import type { ResolvedShare, SharePresentation } from '@/lib/studio/share-types'
import type { ShareTracker } from '@/lib/studio/use-share-tracker'
import { useIdleCountdown } from './BoothExtras'
import CollectionPage from './CollectionPage'
import StackPlayerPage from './StackPlayerPage'
import ItemOverlay, { opensExternally } from './ItemOverlay'
import QuestionForm from './QuestionForm'
import { accentStyle, brandInitial } from './hub-theme'
import { typefaceStyle, useHubTypeface } from './hub-fonts'

/** Content kinds that count as a "download" for analytics purposes. */
const DOWNLOAD_KINDS = new Set(['pdf', 'slides'])

/**
 * Public renderer for a hub share (/s?token=…). Collections render the fully
 * branded landing page edge-to-edge (it carries its own nav); stacks render
 * the guided player — booth mode when the hub is booth-enabled and the link
 * carries ?booth=1 (kiosk displays). Booth lead capture writes a
 * `lead_capture` share event with the viewer's email. Every viewer action is
 * reported to the share tracker so Analytics can rank content by attention
 * and replay the visit step-by-step.
 */
export default function HubShareView({
  resolved,
  boothParam,
  tracker,
  urlToken = null,
  initialView = null,
  viewerEmail = null,
  viewerName = null,
}: {
  resolved: ResolvedShare
  boothParam: boolean
  tracker: ShareTracker
  /** Raw /s?token= value — proves the share to the notify-hub-question and
   *  send-roi-report functions. */
  urlToken?: string | null
  /** ?view= deep link into a presentation share ('landing' | 'demos' | 'roi'). */
  initialView?: string | null
  /** Gate/invite identity, when the share collects it (never re-asked for). */
  viewerEmail?: string | null
  viewerName?: string | null
}) {
  const snapshot = resolved.share.hub_snapshot!
  const [openItem, setOpenItem] = useState<HubItem | null>(null)
  const [qformOpen, setQformOpen] = useState(false)
  const seenItems = useRef<Set<string>>(new Set())
  const totalItems = useMemo(
    () =>
      flattenItems(snapshot.content).length +
      flattenQaItems(snapshot.content).length +
      flattenQaAssets(snapshot.content).length,
    [snapshot],
  )

  // Collections have no linear "end" — completion = having opened every item.
  const markSeen = (item: HubItem) => {
    seenItems.current.add(item.id)
    if (totalItems > 0 && seenItems.current.size >= totalItems) tracker.trackComplete()
  }

  const captureLead = async (email: string): Promise<'ok' | 'preview'> => {
    if (!supabase) return 'ok'
    let sessionId: string | null = null
    try {
      sessionId = localStorage.getItem(`demostacker_share_session_${resolved.share.id}`)
    } catch {}
    await logShareEvent(supabase, {
      share_id: resolved.share.id,
      recipient_id: resolved.recipient?.id ?? null,
      session_id: sessionId ?? 'anon',
      email,
      event_type: 'lead_capture',
    })
    return 'ok'
  }

  // Deliver an ask-a-question submission to the creator (email + notification
  // centre) via the edge function; the share token authorizes the call. The
  // analytics event afterwards is best-effort, like every other tracker write.
  const submitQuestion = async (question: string): Promise<boolean> => {
    if (!supabase || !urlToken) return false
    let sessionId: string | null = null
    try {
      sessionId = localStorage.getItem(`demostacker_share_session_${resolved.share.id}`)
    } catch {}
    try {
      const { error } = await supabase.functions.invoke('notify-hub-question', {
        body: {
          token: urlToken,
          sessionId,
          name: viewerName ?? resolved.recipient?.name ?? null,
          email: viewerEmail ?? resolved.recipient?.email ?? null,
          question,
        },
      })
      if (error) return false
    } catch {
      return false
    }
    await logShareEvent(supabase, {
      share_id: resolved.share.id,
      recipient_id: resolved.recipient?.id ?? null,
      session_id: sessionId ?? 'anon',
      email: viewerEmail ?? resolved.recipient?.email ?? null,
      event_type: 'question_submit',
    })
    return true
  }

  if (snapshot.layout === 'collection') {
    const newTab = snapshot.brand?.content_open_mode === 'newtab'
    const open = (item: HubItem) => {
      const external = newTab || opensExternally(item)
      tracker.trackItemOpen(item, { mode: external ? 'newtab' : 'overlay' })
      if (DOWNLOAD_KINDS.has(item.content_type ?? '')) tracker.trackDownload(item, item.content_type)
      markSeen(item)
      if (!item.url) return
      if (external) window.open(item.url, '_blank', 'noopener')
      else setOpenItem(item)
    }
    const close = () => {
      tracker.setCurrentItem(null)
      setOpenItem(null)
    }
    return (
      <div className="hub-app" style={{ minHeight: '100vh', background: '#fff' }}>
        <CollectionPage
          snapshot={snapshot}
          onOpenItem={open}
          onCtaClick={tracker.trackCta}
          onOpenQuestionForm={() => setQformOpen(true)}
        />
        {openItem && (
          <ItemOverlay
            item={openItem}
            onClose={close}
            onProgress={(fraction) => tracker.trackItemProgress(openItem, fraction)}
          />
        )}
        {qformOpen && (
          <QuestionForm
            brand={snapshot.brand ?? {}}
            page={snapshot.page ?? {}}
            viewerEmail={viewerEmail ?? resolved.recipient?.email ?? null}
            viewerName={viewerName ?? resolved.recipient?.name ?? null}
            onSubmit={submitQuestion}
            onClose={() => setQformOpen(false)}
          />
        )}
      </div>
    )
  }

  const mode = snapshot.booth_enabled && boothParam ? 'booth' : 'guided'
  const renderStack = (navSlot?: React.ReactNode) => (
    <StackPlayerPage
      snapshot={snapshot}
      mode={mode}
      viewedKey={resolved.share.id}
      navSlot={navSlot}
      onItemView={(index, item, topic) => {
        if (!item) return
        tracker.trackItemOpen(item, topic ? { topic_id: topic.id, topic_name: topic.name } : undefined)
        if (DOWNLOAD_KINDS.has(item.content_type ?? '')) tracker.trackDownload(item, item.content_type)
        markSeen(item)
      }}
      onItemProgress={tracker.trackItemProgress}
      onCompleted={tracker.trackComplete}
      onLeadCapture={mode === 'booth' ? captureLead : undefined}
    />
  )

  // Presentation ("event booth") links wrap the player in the landing screen +
  // an always-visible Landing / Demos / ROI navigation.
  if (resolved.share.presentation) {
    return (
      <PresentationStackView
        snapshot={snapshot}
        presentation={resolved.share.presentation}
        booth={mode === 'booth'}
        initialView={initialView}
        shareToken={urlToken}
        renderStack={renderStack}
        onNav={(view) => tracker.trackCta(`present:${view}`)}
        onRoiLead={(email) => {
          void captureLead(email)
        }}
      />
    )
  }

  return (
    <div className="hub-app" style={{ minHeight: '100vh', background: 'var(--bg)' }}>
      {renderStack()}
    </div>
  )
}

// ─── Presentation mode ────────────────────────────────────────────────────────

type PresentView = 'landing' | 'demos' | 'roi'

/**
 * The event-booth presentation shell: a persistent brand bar with Landing /
 * Demos / ROI pills wrapping the attract landing screen, the stack player and
 * the public ROI Calculator. The stack player unmounts when it isn't the
 * active view (stops its media); the calculator stays mounted-but-hidden so a
 * visitor's half-finished estimate survives a detour through the demos. With
 * ?booth=1 an idle timer returns the kiosk to the landing screen.
 */
function PresentationStackView({
  snapshot,
  presentation,
  booth,
  initialView,
  shareToken,
  renderStack,
  onNav,
  onRoiLead,
}: {
  snapshot: HubSnapshot
  presentation: SharePresentation
  booth: boolean
  initialView?: string | null
  shareToken?: string | null
  renderStack: (navSlot?: React.ReactNode) => React.ReactNode
  onNav: (view: PresentView) => void
  onRoiLead: (email: string) => void
}) {
  const { t } = useTranslation()
  const brand = snapshot.brand ?? {}
  const brandName = brand.brand_name || snapshot.name
  useHubTypeface(brand.typeface)
  const rootStyle = { ...accentStyle(brand), ...typefaceStyle(brand) }
  const roi = !!presentation.roi
  const [view, setView] = useState<PresentView>(() =>
    initialView === 'demos' ? 'demos' : initialView === 'roi' && roi ? 'roi' : 'landing',
  )
  const rootRef = useRef<HTMLDivElement | null>(null)

  const go = (next: PresentView) => {
    if (next === view) return
    setView(next)
    onNav(next)
  }

  // Unattended booth: idle back to the attract landing. The stack player's own
  // booth countdown independently resets its topics.
  useIdleCountdown(booth && view !== 'landing', rootRef, () => setView('landing'))

  const views: PresentView[] = roi ? ['landing', 'demos', 'roi'] : ['landing', 'demos']
  const navLabel: Record<PresentView, string> = {
    landing: t('contentHub.present.navLanding'),
    demos: t('contentHub.present.navDemos'),
    roi: t('contentHub.present.navRoi'),
  }
  const nav = (
    <nav className="pnav" aria-label={t('contentHub.present.navAria')}>
      {views.map((v) => (
        <button key={v} className={view === v ? 'on' : ''} onClick={() => go(v)}>
          {navLabel[v]}
        </button>
      ))}
    </nav>
  )

  return (
    <div ref={rootRef} className="hub-app" style={{ minHeight: '100vh', background: 'var(--bg)' }}>
      {view === 'demos' && <div className="presentwrap">{renderStack(nav)}</div>}
      <div className="sv present" style={rootStyle} hidden={view === 'demos'}>
        <div className="svtop">
          <span className="svmark">{brand.logo_url ? <img src={brand.logo_url} alt="" /> : brandInitial(brandName)}</span>
          <span className="svbrand">{brandName}</span>
          <div style={{ marginLeft: 'auto' }}>{nav}</div>
        </div>
        <div className="presentbody" hidden={view !== 'landing'}>
          <LandingScreen
            onExploreDemos={() => go('demos')}
            onCalculateRoi={() => go('roi')}
            showRoi={roi}
          />
        </div>
        {roi && (
          <div className="presentbody" hidden={view !== 'roi'}>
            <MosaicCalculator shareToken={shareToken} onLeadCaptured={onRoiLead} />
          </div>
        )}
      </div>
    </div>
  )
}
