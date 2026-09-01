'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { safeHttpUrl } from '@/lib/safe-url'
import type { DemoEvent, Topic, Video } from '@/lib/types'
import BoothKioskButton from '@/components/BoothKioskButton'
import BoothPlayer from '@/components/BoothPlayer'
import LandingScreen, { type LandingAction } from '@/components/LandingScreen'
import MosaicCalculator from '@/components/MosaicCalculator'
import type { BoothButton, HubSnapshot } from '@/lib/studio/hub-types'
import { useIdleCountdown } from './BoothExtras'
import type { BoothEditing } from './editor/booth-editing'
import { accentStyle, brandInitial } from './hub-theme'
import { typefaceStyle, useHubTypeface } from './hub-fonts'

/** The current page: 'landing' or the id of the active button. */
type BoothView = string

/**
 * The booth experience, shared by the internal Booth View, the public /s
 * share and the editor canvas: a persistent brand bar with a Landing pill
 * plus one pill per configured button, wrapping the attract landing screen,
 * each referenced stack in the classic booth player (topic rail, full-stage
 * viewer, live annotation) and the ROI Calculator. Stack players unmount when
 * they aren't the active view (stops their media); the calculator stays
 * mounted-but-hidden once opened so a visitor's half-finished estimate
 * survives a detour through the demos. URL buttons open in a new tab and
 * never leave the page. With kiosk engaged, an idle timer returns the screen
 * to the landing. In the editor canvas (`editing` set) the stack and ROI
 * views render lightweight placeholders instead of the live surfaces.
 */
export default function BoothExperienceView({
  snapshot,
  resolveStack,
  kiosk = false,
  kioskWhenFullscreen = false,
  initialView = null,
  shareToken = null,
  editing = null,
  showKioskButton = false,
  onNav,
  onOpenUrl,
  onItemView,
  onRoiLead,
}: {
  /** The booth hub, frozen (share) or live (internal / editor). */
  snapshot: HubSnapshot
  /** Resolve a referenced stack hub id to its playable topics. */
  resolveStack: (hubId: string) => DemoEvent | null
  /** Unattended kiosk (public ?booth=1): idle-reset back to the landing. */
  kiosk?: boolean
  /** Booth View + public share: idle-reset only while kiosk fullscreen is engaged. */
  kioskWhenFullscreen?: boolean
  /** ?view= deep link: 'landing', a button id, or 'roi' (first ROI button). */
  initialView?: string | null
  /** Public share mode for the ROI Calculator (token-authorized reports). */
  shareToken?: string | null
  /** Editor canvas: click-to-edit landing slots and the CTA button row,
   *  plus placeholder inner views. */
  editing?: BoothEditing | null
  /** Kiosk-fullscreen toggle in the brand bar (Booth View + public share). */
  showKioskButton?: boolean
  onNav?: (view: BoothView) => void
  onOpenUrl?: (button: BoothButton, href: string) => void
  onItemView?: (item: Video, topic: Topic | null) => void
  onRoiLead?: (email: string) => void
}) {
  const { t } = useTranslation()
  const brand = snapshot.brand ?? {}
  const brandName = brand.brand_name || snapshot.name
  useHubTypeface(brand.typeface)
  const rootStyle = { ...accentStyle(brand), ...typefaceStyle(brand) }

  // Effective buttons: unrenderable entries dropped for viewers (empty label,
  // a stack that no longer resolves, an unsafe link). The editor shows them
  // all — a just-added blank button must stay on the canvas to be edited.
  const buttons: BoothButton[] = editing
    ? snapshot.content?.buttons ?? []
    : (snapshot.content?.buttons ?? []).filter((b) => {
        if (!b?.label?.trim()) return false
        if (b.target === 'hub') return !!(b.hub_id && resolveStack(b.hub_id))
        if (b.target === 'url') return !!safeHttpUrl(b.url)
        return b.target === 'roi'
      })

  const [view, setView] = useState<BoothView>(() => {
    if (!initialView || initialView === 'landing') return 'landing'
    const byId = buttons.find((b) => b.id === initialView && b.target !== 'url')
    if (byId) return byId.id
    if (initialView === 'roi') return buttons.find((b) => b.target === 'roi')?.id ?? 'landing'
    return 'landing'
  })
  // The calculator mounts on first open and then stays (hidden) so a
  // half-finished estimate survives a detour through the demos.
  const [roiOpened, setRoiOpened] = useState(false)
  const rootRef = useRef<HTMLDivElement | null>(null)

  const active = buttons.find((b) => b.id === view) ?? null
  useEffect(() => {
    if (active?.target === 'roi') setRoiOpened(true)
  }, [active])

  const go = (next: BoothView) => {
    if (next === view) return
    setView(next)
    onNav?.(next)
  }

  const openUrl = (button: BoothButton) => {
    const href = safeHttpUrl(button.url)
    if (!href) return
    onOpenUrl?.(button, href)
    window.open(href, '_blank', 'noopener')
  }

  // Internal kiosk state: engaged via BoothKioskButton (html.booth-kiosk +
  // fullscreen); a presenter browsing normally is never yanked back.
  const [fullscreen, setFullscreen] = useState(false)
  useEffect(() => {
    if (!kioskWhenFullscreen) return
    const onChange = () => setFullscreen(!!document.fullscreenElement)
    onChange()
    document.addEventListener('fullscreenchange', onChange)
    return () => document.removeEventListener('fullscreenchange', onChange)
  }, [kioskWhenFullscreen])

  const idleActive = (kiosk || (kioskWhenFullscreen && fullscreen)) && view !== 'landing' && !editing
  useIdleCountdown(idleActive, rootRef, () => setView('landing'))

  const nav = (
    <nav className="pnav" aria-label={t('contentHub.present.navAria')}>
      <button className={view === 'landing' ? 'on' : ''} onClick={() => go('landing')}>
        {t('contentHub.present.navLanding')}
      </button>
      {buttons.map((b) =>
        b.target === 'url' ? (
          <button key={b.id} onClick={() => openUrl(b)}>{b.label.trim() || t('contentHub.boothEditor.buttonPlaceholder')} ↗</button>
        ) : (
          <button key={b.id} className={view === b.id ? 'on' : ''} onClick={() => go(b.id)}>
            {b.label.trim() || t('contentHub.boothEditor.buttonPlaceholder')}
          </button>
        ),
      )}
    </nav>
  )

  const landingActions: LandingAction[] = buttons.map((b) => ({
    label: b.label,
    external: b.target === 'url',
    onClick: () => (b.target === 'url' ? openUrl(b) : go(b.id)),
    slot: `booth.btn.${b.id}.label`,
  }))

  // Resolve the active stack once per button change, not per render: the
  // resolvers build a fresh DemoEvent each call, and BoothPlayer restarts to
  // its first item whenever its `topics` identity changes. With the kiosk
  // idle countdown ticking (fullscreen or ?booth=1) this view re-renders
  // every second, which kept yanking the player back to the first video.
  // Swapping buttons still remounts the player via key={active.id}.
  const resolveStackRef = useRef(resolveStack)
  resolveStackRef.current = resolveStack
  const activeStackId = active?.target === 'hub' ? active.hub_id ?? null : null
  const activeStack = useMemo(
    () => (activeStackId ? resolveStackRef.current(activeStackId) : null),
    [activeStackId],
  )

  return (
    <div ref={rootRef} className="hub-app" style={{ height: '100%', background: 'var(--bg)' }}>
      <div className="sv present" style={rootStyle}>
        <div className="svtop">
          <span className="svmark">{brand.logo_url ? <img src={brand.logo_url} alt="" /> : brandInitial(brandName)}</span>
          <span className="svbrand">{brandName}</span>
          <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 10 }}>
            {nav}
            {showKioskButton && <BoothKioskButton />}
          </div>
        </div>

        {/* Landing (attract) */}
        <div className="presentbody" hidden={view !== 'landing'}>
          <LandingScreen actions={landingActions} page={snapshot.page ?? null} editing={editing} />
        </div>

        {/* Active stack — classic booth player; keyed so switching stacks
            always starts fresh, and unmounting stops any playing media. */}
        {activeStack && !editing && (
          <div key={active!.id} className="presentbody">
            <BoothPlayer
              topics={activeStack.topics}
              onItemView={onItemView}
              showKioskButton={false}
            />
          </div>
        )}

        {/* ROI Calculator — mounted after first open, then kept warm. */}
        {roiOpened && !editing && (
          <div className="presentbody" hidden={active?.target !== 'roi'}>
            <MosaicCalculator shareToken={shareToken} onLeadCaptured={onRoiLead} />
          </div>
        )}

        {/* Editor canvas: inner views as placeholders, not live surfaces. */}
        {editing && active && (
          <div className="presentbody boothph">
            <div className="boothphcard">
              <b>{active.label}</b>
              <span>
                {active.target === 'roi'
                  ? t('contentHub.boothEditor.placeholderRoi')
                  : t('contentHub.boothEditor.placeholderStack', {
                      name: (active.hub_id && resolveStack(active.hub_id)?.name) || active.label,
                    })}
              </span>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
