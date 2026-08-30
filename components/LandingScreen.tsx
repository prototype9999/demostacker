'use client'

import Image from 'next/image'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { Trans, useTranslation } from 'react-i18next'
import type { HubPage } from '@/lib/studio/hub-types'
import { MAX_BOOTH_BUTTONS } from '@/lib/studio/hub-types'
import { resolveSlot } from '@/components/studio/hub/hub-theme'
import { HubIcons as I } from '@/components/studio/hub/hub-icons'
import type { BoothEditing } from '@/components/studio/hub/editor/booth-editing'
import BoothButtonMenu from '@/components/studio/hub/editor/BoothButtonMenu'
import InlineText from '@/components/studio/hub/editor/InlineText'
import { useViewMode } from '@/lib/view-mode-context'

const HEARTBEAT_DURATION = 2.4 // seconds per full cycle

/** One landing CTA: presentation shares configure these per link. */
export interface LandingAction {
  label: string
  onClick: () => void
  /** Opens outside the page (an external URL) — rendered with a ↗ mark. */
  external?: boolean
  /** Booth buttons: the label's text slot, so formatting overrides apply. */
  slot?: string
}

/** The hero CTA (first button) — shared by the viewer row and the editor. */
const PRIMARY_CTA: React.CSSProperties = {
  backgroundColor: '#F47B20',
  color: '#fff',
  padding: '1.25rem 3rem',
  fontSize: 'clamp(1.1rem, 2vw, 1.6rem)',
  boxShadow: '0 4px 20px rgba(244,123,32,0.35)',
  letterSpacing: '0.01em',
  transition: 'background-color 0.15s, box-shadow 0.15s',
}

/** Outlined secondary CTAs (every button after the first). */
const SECONDARY_CTA: React.CSSProperties = {
  backgroundColor: 'transparent',
  color: '#14213D',
  border: '2.5px solid #14213D',
  padding: '1.25rem 3rem',
  fontSize: 'clamp(1.1rem, 2vw, 1.6rem)',
  letterSpacing: '0.01em',
  transition: 'background-color 0.15s, color 0.15s',
}

/**
 * The booth attract screen. With no props it drives the internal booth
 * (Hub menu / Calculator routes); presentation-mode share links pass their
 * own CTA handlers to switch views in place — either the classic pair via
 * `onExploreDemos`/`onCalculateRoi` (`showRoi={false}` when the share was
 * published without the ROI Calculator), or a fully custom `actions` list.
 */
export default function LandingScreen({
  onExploreDemos,
  onCalculateRoi,
  showRoi = true,
  actions,
  page,
  editing = null,
}: {
  onExploreDemos?: () => void
  onCalculateRoi?: () => void
  showRoi?: boolean
  /** Overrides the default CTA pair entirely when provided (non-empty). */
  actions?: LandingAction[]
  /** Booth surfaces: text overrides for the booth.* slots. Absent = the
   *  classic internal landing, rendered exactly as before. */
  page?: HubPage | null
  /** Booth editor canvas: click-to-edit the landing text slots AND the CTA
   *  row (rename / retarget / reorder / add / remove buttons in place). */
  editing?: BoothEditing | null
} = {}) {
  const router = useRouter()
  const { t } = useTranslation()
  const { setViewMode } = useViewMode()
  // The editor canvas's "+ add button" menu (band-style: toggle, no outside-click close).
  const [addOpen, setAddOpen] = useState(false)

  function handleExploreDemos() {
    if (onExploreDemos) {
      onExploreDemos()
      return
    }
    setViewMode('menu')
    router.push('/hub')
  }

  function handleCalculateROI() {
    if (onCalculateRoi) {
      onCalculateRoi()
      return
    }
    setViewMode('menu')
    router.push('/calculator')
  }

  const ctas: LandingAction[] =
    actions && actions.length > 0
      ? actions
      : [
          { label: t('landing.exploreDemos'), onClick: handleExploreDemos },
          ...(showRoi ? [{ label: t('landing.calculateRoi'), onClick: handleCalculateROI }] : []),
        ]

  // Booth surfaces pass `page` (and the editor also `editing`); without either
  // this is the classic internal landing, rendered exactly as before.
  const slotted = page !== undefined || !!editing
  const isHidden = (slot: string) => !!page?.overrides?.[slot]?.hidden

  return (
    <div
      className="flex flex-col items-center justify-center w-full h-full select-none"
      style={{ background: 'linear-gradient(160deg, #f0f0f0 0%, #fafafa 60%, #f5f0eb 100%)' }}
    >
      <style>{`
        @keyframes beat-up {
          0%, 100% { transform: scale(1); }
          25%       { transform: scale(1.06); }
          50%       { transform: scale(1); }
        }
        @keyframes beat-down {
          0%, 100% { transform: scale(1); }
          25%       { transform: scale(0.94); }
          50%       { transform: scale(1); }
        }
        .btn-beat-up {
          animation: beat-up ${HEARTBEAT_DURATION}s ease-in-out infinite;
        }
        .btn-beat-down {
          animation: beat-down ${HEARTBEAT_DURATION}s ease-in-out infinite;
        }
        .btn-beat-up:hover,
        .btn-beat-down:hover {
          animation-play-state: paused;
        }
      `}</style>

      {/* Logo */}
      <div className="mb-14" style={{ filter: 'drop-shadow(0 8px 24px rgba(244,123,32,0.30))' }}>
        <LogoImage />
      </div>

      {slotted ? (
        <>
          {/* Booth surfaces: owner-editable text slots (i18n defaults). */}
          <InlineText
            slot="booth.headline"
            fallback={t('landing.headline')}
            page={page ?? null}
            editing={editing}
            as="h1"
            block
            defaultAlign="center"
            className="text-center font-bold leading-tight mb-5"
            style={{ fontSize: 'clamp(3.2rem, 8vw, 7.2rem)', color: '#14213D', letterSpacing: '-0.03em' }}
          />
          <div
            className="text-center mb-16"
            style={{ fontSize: 'clamp(1.4rem, 2.8vw, 2.1rem)', color: '#5a6a7a', maxWidth: '960px', lineHeight: 1.5 }}
          >
            {!isHidden('booth.tagline') &&
              (!page?.overrides?.['booth.tagline']?.text && !editing ? (
                // Unedited viewers keep the classic line with the <pct> highlight.
                <p style={{ margin: 0 }}>
                  <Trans
                    i18nKey="landing.tagline"
                    components={{ pct: <span style={{ fontSize: '1.2em', color: '#F47B20' }} /> }}
                  />
                </p>
              ) : (
                <InlineText
                  slot="booth.tagline"
                  fallback={t('landing.tagline').replace(/<\/?pct>/g, '')}
                  page={page ?? null}
                  editing={editing}
                  as="p"
                  block
                  defaultAlign="center"
                  style={{ margin: 0 }}
                />
              ))}
            {!isHidden('booth.subline') && (
              <InlineText
                slot="booth.subline"
                fallback={`${t('landing.withMosaic')} ${t('landing.semanticLayer')}`}
                page={page ?? null}
                editing={editing}
                as="p"
                block
                defaultAlign="center"
                style={{ margin: 0, fontWeight: 600, color: '#14213D' }}
              />
            )}
          </div>
        </>
      ) : (
        <>
          {/* Headline */}
          <h1
            className="text-center font-bold leading-tight mb-5"
            style={{ fontSize: 'clamp(3.2rem, 8vw, 7.2rem)', color: '#14213D', letterSpacing: '-0.03em' }}
          >
            {t('landing.headline')}
          </h1>

          {/* Subtitle */}
          <p
            className="text-center mb-16"
            style={{ fontSize: 'clamp(1.4rem, 2.8vw, 2.1rem)', color: '#5a6a7a', maxWidth: '960px', lineHeight: 1.5 }}
          >
            <Trans
              i18nKey="landing.tagline"
              components={{ pct: <span style={{ fontSize: '1.2em', color: '#F47B20' }} /> }}
            />
            <br />
            <span style={{ fontWeight: 600, color: '#14213D' }}>{t('landing.withMosaic')}</span>
            {' '}{t('landing.semanticLayer')}
          </p>
        </>
      )}

      {/* CTAs — alternating heartbeat: neighbours expand while the others contract */}
      <div className="flex items-center gap-8 flex-wrap justify-center">
        {editing ? (
          <>
            {/* Editor canvas: each button is a click-to-edit slot with hover
                reorder/remove tools; the toolbar's chain button picks the
                destination. Glyphs and the heartbeat return outside editing. */}
            {editing.boothButtons.map((b, i) => (
              <span className="bcta" key={b.id}>
                <div className="stattools">
                  <button
                    title={t('contentHub.editor.moveStatLeft')}
                    disabled={i === 0}
                    onClick={(e) => { e.stopPropagation(); editing.moveBoothButton(b.id, -1) }}
                  >{I.chevronLeft(12)}</button>
                  <button
                    title={t('contentHub.editor.moveStatRight')}
                    disabled={i === editing.boothButtons.length - 1}
                    onClick={(e) => { e.stopPropagation(); editing.moveBoothButton(b.id, 1) }}
                  >{I.chevronRight(12)}</button>
                  <button
                    title={t('contentHub.editor.removeButton')}
                    onClick={(e) => { e.stopPropagation(); editing.removeBoothButton(b.id) }}
                  >{I.close(11)}</button>
                </div>
                <InlineText
                  slot={`booth.btn.${b.id}.label`}
                  fallback={b.label.trim() || t('contentHub.boothEditor.buttonPlaceholder')}
                  page={page ?? null}
                  editing={editing}
                  as="button"
                  className="flex items-center font-semibold rounded-xl focus:outline-none"
                  style={i === 0 ? PRIMARY_CTA : SECONDARY_CTA}
                  showLink
                  linkActive
                  linkMenu={(close) => (
                    <BoothButtonMenu
                      button={b}
                      stacks={editing.boothStacks}
                      canRoi={editing.canRoi}
                      onTarget={(v) => { editing.setBoothButtonTarget(b.id, v); close() }}
                      onUrl={(u) => { editing.setBoothButtonUrl(b.id, u); close() }}
                    />
                  )}
                  commitOverride={(v) => editing.commitBoothButtonLabel(b.id, v)}
                />
              </span>
            ))}
            {editing.boothButtons.length < MAX_BOOTH_BUTTONS && (
              <span className="bcta">
                <button
                  className="bctaadd"
                  title={t('contentHub.boothEditor.addButton')}
                  aria-haspopup="menu"
                  aria-expanded={addOpen}
                  onClick={(e) => { e.stopPropagation(); setAddOpen((o) => !o) }}
                >
                  {I.plus(20)}
                </button>
                {addOpen && (
                  <div className="elinkpop up" role="menu" onClick={(e) => e.stopPropagation()}>
                    {editing.boothStacks.some((s) => !editing.boothButtons.some((b) => b.hub_id === s.id)) && (
                      <button className="elrow" role="menuitem" onClick={() => { editing.addBoothButton('hub'); setAddOpen(false) }}>
                        {I.stack(13)}
                        {t('contentHub.boothEditor.addStackOption')}
                      </button>
                    )}
                    {editing.canRoi && !editing.boothButtons.some((b) => b.target === 'roi') && (
                      <button className="elrow" role="menuitem" onClick={() => { editing.addBoothButton('roi'); setAddOpen(false) }}>
                        {I.views(13)}
                        {t('contentHub.boothEditor.targetRoi')}
                      </button>
                    )}
                    <button className="elrow" role="menuitem" onClick={() => { editing.addBoothButton('url'); setAddOpen(false) }}>
                      {I.globe(13)}
                      {t('contentHub.boothEditor.targetUrl')}
                    </button>
                  </div>
                )}
              </span>
            )}
          </>
        ) : (
          ctas.map((action, i) =>
            i === 0 ? (
              <button
                key={i}
                onClick={action.onClick}
                className="btn-beat-up flex items-center gap-3 font-semibold rounded-xl focus:outline-none"
                style={{ ...PRIMARY_CTA, ...(action.slot ? resolveSlot(page ?? null, action.slot, action.label).style : undefined) }}
                onMouseEnter={(e) => { e.currentTarget.style.backgroundColor = '#e06d18'; e.currentTarget.style.boxShadow = '0 6px 28px rgba(244,123,32,0.5)' }}
                onMouseLeave={(e) => { e.currentTarget.style.backgroundColor = '#F47B20'; e.currentTarget.style.boxShadow = '0 4px 20px rgba(244,123,32,0.35)' }}
              >
                {action.label}
                {action.external ? <ExternalMark /> : (
                  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                    <line x1="5" y1="12" x2="19" y2="12"/>
                    <polyline points="12 5 19 12 12 19"/>
                  </svg>
                )}
              </button>
            ) : (
              <button
                key={i}
                onClick={action.onClick}
                className={`${i % 2 === 0 ? 'btn-beat-up' : 'btn-beat-down'} flex items-center gap-3 font-semibold rounded-xl focus:outline-none`}
                style={{ ...SECONDARY_CTA, ...(action.slot ? resolveSlot(page ?? null, action.slot, action.label).style : undefined) }}
                onMouseEnter={(e) => { e.currentTarget.style.backgroundColor = '#14213D'; e.currentTarget.style.color = '#fff' }}
                onMouseLeave={(e) => { e.currentTarget.style.backgroundColor = 'transparent'; e.currentTarget.style.color = '#14213D' }}
              >
                {action.label}
                {action.external && <ExternalMark />}
              </button>
            ),
          )
        )}
      </div>
    </div>
  )
}

function ExternalMark() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
      <path d="M7 17 17 7" />
      <path d="M9 7h8v8" />
    </svg>
  )
}

function LogoImage() {
  // Tries the high-res PNG; falls back to the SVG already in /public
  return (
    <Image
      src="/Strategy_Brand_Mark_Orange_HighRes.png"
      alt="Strategy"
      width={400}
      height={110}
      priority
      style={{ objectFit: 'contain', width: 'clamp(320px, 45vw, 660px)', height: 'auto' }}
      onError={(e) => {
        e.currentTarget.src = '/strategy-logo.svg'
      }}
    />
  )
}
