'use client'

import { useTranslation } from 'react-i18next'
import type { Hub } from '@/lib/studio/hub-types'
import { toDemoEvent, toHubSnapshot } from '@/lib/studio/hub-types'
import BoothExperienceView from './BoothExperienceView'
import PreviewChrome from './PreviewChrome'

/**
 * In-studio preview of a booth hub — the real experience (live landing,
 * referenced stacks in the booth player, the ROI Calculator) in a
 * viewport-height frame. No device toggle: the booth is a kiosk surface.
 */
export default function BoothPreview({
  hub,
  ownStacks,
  canEdit,
  onBack,
  onEdit,
  onSaveShare,
}: {
  hub: Hub
  /** The owner's active stack hubs, for resolving the landing buttons. */
  ownStacks: Hub[]
  canEdit: boolean
  onBack: () => void
  onEdit: () => void
  onSaveShare: () => void
}) {
  const { t } = useTranslation()

  return (
    <div className="page" style={{ flex: 1, minHeight: 0 }}>
      <PreviewChrome
        onBack={onBack}
        tag={t('contentHub.preview.boothTag')}
        actions={
          canEdit ? (
            <>
              <button className="btn btns" onClick={onEdit}>{t('contentHub.preview.editBooth')}</button>
              <button className="btn btnp" onClick={onSaveShare}>{t('contentHub.preview.publishShare')}</button>
            </>
          ) : null
        }
      />
      <div className="pvstage">
        <div className="frame boothframe">
          <BoothExperienceView
            snapshot={toHubSnapshot(hub)}
            resolveStack={(id) => {
              const stack = ownStacks.find((h) => h.id === id)
              return stack ? toDemoEvent(stack) : null
            }}
          />
        </div>
      </div>
    </div>
  )
}
