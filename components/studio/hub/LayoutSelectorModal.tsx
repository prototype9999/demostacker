'use client'

import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { HubLayout } from '@/lib/studio/hub-types'
import Modal from '@/components/ui/Modal'
import { HubIcons as I } from './hub-icons'

/**
 * The create-hub layout picker: Stack View (guided playlist), Collection View
 * (branded landing page) or Booth Mode (event-kiosk landing over your
 * stacks + the ROI Calculator). Continue hands the choice back to the page
 * shell, which creates the hub and opens it straight in the editor.
 */
export default function LayoutSelectorModal({
  onClose,
  onContinue,
  busy,
}: {
  onClose: () => void
  onContinue: (layout: HubLayout) => void
  busy?: boolean
}) {
  const { t } = useTranslation()
  const [layout, setLayout] = useState<HubLayout>('stack')

  return (
    <Modal open onClose={onClose} maxWidth={1080} title={t('contentHub.create.title')} subtitle={t('contentHub.create.subtitle')}>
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
          </button>

          <button className={`opt ${layout === 'booth' ? 'on' : ''}`} onClick={() => setLayout('booth')}>
            <span className="radio" />
            <div className="illu">
              <div className="mock mbooth" style={{ width: '100%' }}>
                <div className="mbtop">
                  <i style={{ width: 22 }} /><i style={{ width: 14, marginLeft: 'auto' }} /><i style={{ width: 14 }} /><i style={{ width: 14 }} />
                </div>
                <div className="mbhero">
                  <i className="h1" /><i className="h2" />
                  <div className="mbctas"><span className="hot" /><span /></div>
                </div>
              </div>
            </div>
            <h4>{t('contentHub.create.boothCardTitle')}</h4>
            <p>{t('contentHub.create.boothCardDesc')}</p>
            <div className="feat">
              <span>{t('contentHub.create.chipKiosk')}</span>
              <span>{t('contentHub.create.chipAttract')}</span>
              <span>{t('contentHub.create.chipMultiStack')}</span>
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
          <button className="btn btnp" disabled={busy} onClick={() => onContinue(layout)}>
            {t('contentHub.create.continue')}
            {I.arrowRight()}
          </button>
        </div>
      </div>
    </Modal>
  )
}
