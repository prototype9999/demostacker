'use client'

import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { Hub } from '@/lib/studio/hub-types'
import { toHubSnapshot } from '@/lib/studio/hub-types'
import PreviewChrome, { type PreviewDevice } from './PreviewChrome'
import StackPlayerPage, { type StackMode } from './StackPlayerPage'

/** In-studio preview of a stack hub with the Guided | Booth mode toggle. */
export default function StackPreview({
  hub,
  mode,
  onMode,
  canEdit,
  presenterName,
  onBack,
  onEdit,
  onSaveShare,
}: {
  hub: Hub
  mode: StackMode
  onMode: (m: StackMode) => void
  canEdit: boolean
  presenterName: string
  onBack: () => void
  onEdit: () => void
  onSaveShare: () => void
}) {
  const { t } = useTranslation()
  const [device, setDevice] = useState<PreviewDevice>('desktop')

  return (
    <div className="page" style={{ flex: 1, minHeight: 0 }}>
      <PreviewChrome
        onBack={onBack}
        tag={t('contentHub.preview.stackTag')}
        center={
          <div className="pvseg">
            <button className={`mode ${mode === 'guided' ? 'on' : ''}`} onClick={() => onMode('guided')}>
              {t('contentHub.preview.modeGuided')}
            </button>
            <button className={`mode ${mode === 'booth' ? 'on' : ''}`} onClick={() => onMode('booth')}>
              {t('contentHub.preview.modeBooth')}
            </button>
          </div>
        }
        device={device}
        onDevice={setDevice}
        actions={
          canEdit ? (
            <>
              <button className="btn btns" onClick={onEdit}>{t('contentHub.preview.editStack')}</button>
              <button className="btn btnp" onClick={onSaveShare}>{t('contentHub.preview.publishShare')}</button>
            </>
          ) : null
        }
      />
      <div className="pvstage">
        <div className={`frame ${device === 'mobile' ? 'mobile' : ''}`}>
          <StackPlayerPage
            snapshot={toHubSnapshot(hub)}
            mode={mode}
            presenterName={presenterName}
            viewedKey={`preview-${hub.id}`}
            onLeadCapture={async () => 'preview'}
          />
        </div>
      </div>
    </div>
  )
}
