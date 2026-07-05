'use client'

import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { HubLayout } from '@/lib/studio/hub-types'
import Modal from '@/components/ui/Modal'
import { HubIcons as I } from './hub-icons'

/**
 * The create-hub layout picker: Stack View (guided playlist, with an embedded
 * Booth-mode toggle) vs Collection View (branded landing page). Continue hands
 * the choice back to the page shell, which creates the hub and routes straight
 * to the matching preview (per the design's flow).
 */
export default function LayoutSelectorModal({
  onClose,
  onContinue,
  busy,
}: {
  onClose: () => void
  onContinue: (layout: HubLayout, booth: boolean) => void
  busy?: boolean
}) {
  const { t } = useTranslation()
  const [layout, setLayout] = useState<HubLayout>('stack')
  const [booth, setBooth] = useState(false)

  return (
    <Modal open onClose={onClose} maxWidth={920} title={t('contentHub.create.title')} subtitle={t('contentHub.create.subtitle')}>
      <div className="hub-app">
        <div className="opts">
          <button className={`opt ${layout === 'stack' ? 'on' : ''}`} onClick={() => setLayout('stack')}>
            <span className="radio" />
            <div className="illu">
              <div className="mock mstack" style={{ width: '100%' }}>
                <div className="msbar">
                  <i className="hot" /><i style={{ width: '80%' }} /><i style={{ width: '62%' }} /><i style={{ width: '74%' }} /><i style={{ width: '54%' }} /><i style={{ width: '68%' }} />
                </div>
                <div className="mspane"><span /></div>
              </div>
            </div>
            <h4>{t('contentHub.create.stackTitle')}</h4>
            <p>{t('contentHub.create.stackDesc')}</p>
            <div className="feat">
              <span>{t('contentHub.create.chipSequential')}</span>
              <span>{t('contentHub.create.chipSidebar')}</span>
              <span>{t('contentHub.create.chipOneOnOne')}</span>
            </div>
            <div className="setrow">
              <div style={{ flex: 1 }}>
                <div className="t">{t('contentHub.create.boothTitle')}</div>
                <div className="d">{t('contentHub.create.boothDesc')}</div>
              </div>
              <span
                className={`tgl ${booth ? 'on' : ''}`}
                role="switch"
                aria-checked={booth}
                onClick={(e) => {
                  e.stopPropagation()
                  setBooth((b) => !b)
                  setLayout('stack')
                }}
              />
            </div>
          </button>

          <button className={`opt ${layout === 'collection' ? 'on' : ''}`} onClick={() => setLayout('collection')}>
            <span className="radio" />
            <div className="illu">
              <div className="mock mgrid" style={{ width: '100%' }}>
                <div className="mgtop">
                  <i style={{ width: 30 }} /><i style={{ width: 16, marginLeft: 'auto' }} /><i style={{ width: 16 }} />
                </div>
                <div className="mgbody"><span /><span /><span /><span /><span /><span /></div>
              </div>
            </div>
            <h4>{t('contentHub.create.collectionTitle')}</h4>
            <p>{t('contentHub.create.collectionDesc')}</p>
            <div className="feat">
              <span>{t('contentHub.create.chipBranding')}</span>
              <span>{t('contentHub.create.chipBrowsable')}</span>
              <span>{t('contentHub.create.chipAnalytics')}</span>
            </div>
          </button>
        </div>

        <div className="mfoot">
          <button className="btn btng" onClick={onClose}>{t('contentHub.create.cancel')}</button>
          <button
            className="btn btnp"
            disabled={busy}
            onClick={() => onContinue(layout, layout === 'stack' && booth)}
          >
            {t('contentHub.create.continue')}
            {I.arrowRight()}
          </button>
        </div>
      </div>
    </Modal>
  )
}
