'use client'

import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { HubIcons as I } from './hub-icons'

export type PreviewDevice = 'desktop' | 'mobile'

/**
 * Sticky top bar for the preview / editor screens: back button, a small
 * screen tag, optional extra segments (e.g. Guided|Booth), the device
 * (desktop/mobile) segment, and right-side actions.
 */
export default function PreviewChrome({
  onBack,
  backLabel,
  tag,
  left,
  center,
  device,
  onDevice,
  actions,
}: {
  onBack: () => void
  backLabel?: string
  tag?: string
  /** Extra content next to the back button (editor: name + badge). */
  left?: ReactNode
  /** Extra segments in the middle group (e.g. mode toggle). */
  center?: ReactNode
  device?: PreviewDevice
  onDevice?: (d: PreviewDevice) => void
  actions?: ReactNode
}) {
  const { t } = useTranslation()
  return (
    <div className="pvchrome">
      <div className="fx ac gap12" style={{ minWidth: 0 }}>
        <button className="pvback" onClick={onBack}>
          {I.back()}
          {backLabel ?? t('contentHub.preview.backToHubs')}
        </button>
        {left}
      </div>
      <div className="fx ac gap12">
        {tag && <span className="pvtag">{tag}</span>}
        {center}
        {device && onDevice && (
          <div className="pvseg">
            <button className={device === 'desktop' ? 'on' : ''} onClick={() => onDevice('desktop')} title={t('contentHub.preview.deviceDesktop')}>
              {I.monitor()}
            </button>
            <button className={device === 'mobile' ? 'on' : ''} onClick={() => onDevice('mobile')} title={t('contentHub.preview.deviceMobile')}>
              {I.phone()}
            </button>
          </div>
        )}
      </div>
      <div className="fx ac gap12">{actions}</div>
    </div>
  )
}
