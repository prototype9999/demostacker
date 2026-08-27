'use client'

import { useTranslation } from 'react-i18next'
import type { HubBrand } from '@/lib/studio/hub-types'
import { HubIcons as I } from '../hub-icons'
import type { PreviewDevice } from '../PreviewChrome'

const PLACEMENTS = ['left', 'right', 'bottom'] as const
type Placement = (typeof PLACEMENTS)[number]

const PLACEMENT_LABEL_KEYS: Record<Placement, string> = {
  left: 'contentHub.editor.topicsLeft',
  right: 'contentHub.editor.topicsRight',
  bottom: 'contentHub.editor.topicsBottom',
}

/** Pure-CSS layout sketch for a placement pill (dark rail block vs page block). */
function Mini({ placement }: { placement: Placement }) {
  if (placement === 'bottom') {
    return (
      <span className="mm colm">
        <span className="mmp" />
        <span className="mmr h" />
      </span>
    )
  }
  return (
    <span className="mm">
      {placement === 'left' && <span className="mmr" />}
      <span className="mmp" />
      {placement === 'right' && <span className="mmr" />}
    </span>
  )
}

/**
 * The stack editor's layout strip above the live preview: topic-rail placement
 * pills, the nested/split items segment and the desktop/mobile device toggle.
 * Writes straight to the hub brand, so undo/redo and autosave apply for free.
 */
export default function StackLayoutBar({
  brand,
  onBrand,
  booth,
  device,
  onDevice,
}: {
  brand: HubBrand
  onBrand: (patch: Partial<HubBrand>) => void
  /** Exclusive booth switch — an immediate action confirmed and persisted by
   *  the page shell, deliberately NOT part of the brand draft/undo pipeline. */
  booth?: { enabled: boolean; busy: boolean; onToggle: () => void }
  device: PreviewDevice
  onDevice: (d: PreviewDevice) => void
}) {
  const { t } = useTranslation()
  const placement = brand.stack_topics ?? 'left'
  // Bottom placement always splits — the player ignores 'nested' there.
  const isBottom = placement === 'bottom'
  const itemsMode = isBottom ? 'split' : (brand.stack_items ?? 'split')

  return (
    <div className="laybar">
      <span className="lbe">{t('contentHub.editor.stackLayout')}</span>
      {PLACEMENTS.map((p) => (
        <button key={p} className={`lp ${placement === p ? 'on' : ''}`} onClick={() => onBrand({ stack_topics: p })}>
          <Mini placement={p} />
          {t(PLACEMENT_LABEL_KEYS[p])}
        </button>
      ))}
      <span className="lbdiv" />
      <span className="lbe">{t('contentHub.editor.itemsLabel')}</span>
      <div className="pvseg">
        <button
          className={`mode ${itemsMode === 'nested' ? 'on' : ''}`}
          disabled={isBottom}
          title={isBottom ? t('contentHub.editor.nestedUnavailable') : undefined}
          onClick={() => onBrand({ stack_items: 'nested' })}
        >
          {t('contentHub.editor.itemsNested')}
        </button>
        <button className={`mode ${itemsMode === 'split' ? 'on' : ''}`} onClick={() => onBrand({ stack_items: 'split' })}>
          {t('contentHub.editor.itemsSplit')}
        </button>
      </div>
      {booth && (
        <>
          <span className="lbdiv" />
          <span className="lbe">{t('contentHub.editor.boothLabel')}</span>
          <span
            className={`tglsm ${booth.enabled ? 'on' : ''}`}
            role="switch"
            aria-checked={booth.enabled}
            aria-disabled={booth.busy || undefined}
            style={booth.busy ? { opacity: 0.55, cursor: 'default' } : undefined}
            title={t(booth.enabled ? 'contentHub.editor.boothToggleOn' : 'contentHub.editor.boothToggleOff')}
            onClick={booth.busy ? undefined : booth.onToggle}
          />
          {booth.enabled && (
            <span className="boothbadge">
              <span className="dot" />
              {t('contentHub.list.onBooth')}
            </span>
          )}
        </>
      )}
      <div className="f1" />
      <div className="pvseg">
        <button className={device === 'desktop' ? 'on' : ''} onClick={() => onDevice('desktop')} title={t('contentHub.preview.deviceDesktop')}>
          {I.monitor()}
        </button>
        <button className={device === 'mobile' ? 'on' : ''} onClick={() => onDevice('mobile')} title={t('contentHub.preview.deviceMobile')}>
          {I.phone()}
        </button>
      </div>
    </div>
  )
}
