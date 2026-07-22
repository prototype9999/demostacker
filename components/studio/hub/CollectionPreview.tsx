'use client'

import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { Hub, HubItem } from '@/lib/studio/hub-types'
import { toHubSnapshot } from '@/lib/studio/hub-types'
import CollectionPage from './CollectionPage'
import ItemOverlay, { opensExternally } from './ItemOverlay'
import PreviewChrome, { type PreviewDevice } from './PreviewChrome'
import QuestionForm from './QuestionForm'

/** In-studio preview of a collection hub — the branded page in a device frame. */
export default function CollectionPreview({
  hub,
  canEdit,
  onBack,
  onEditBranding,
  onSaveShare,
}: {
  hub: Hub
  canEdit: boolean
  onBack: () => void
  onEditBranding: () => void
  onSaveShare: () => void
}) {
  const { t } = useTranslation()
  const [device, setDevice] = useState<PreviewDevice>('desktop')
  const [openItem, setOpenItem] = useState<HubItem | null>(null)
  const [qformOpen, setQformOpen] = useState(false)

  const newTab = hub.brand?.content_open_mode === 'newtab'
  const openItemHandler = (item: HubItem) => {
    if (!item.url) return
    if (newTab || opensExternally(item)) window.open(item.url, '_blank', 'noopener')
    else setOpenItem(item)
  }

  return (
    <div className="page" style={{ flex: 1, minHeight: 0 }}>
      <PreviewChrome
        onBack={onBack}
        tag={t('contentHub.preview.collectionTag')}
        device={device}
        onDevice={setDevice}
        actions={
          canEdit ? (
            <>
              <button className="btn btns" onClick={onEditBranding}>{t('contentHub.preview.editBranding')}</button>
              <button className="btn btnp" onClick={onSaveShare}>{t('contentHub.preview.saveShare')}</button>
            </>
          ) : null
        }
      />
      <div className="pvstage">
        <div className={`frame ${device === 'mobile' ? 'mobile' : ''}`}>
          <CollectionPage snapshot={toHubSnapshot(hub)} onOpenItem={openItemHandler} onOpenQuestionForm={() => setQformOpen(true)} />
        </div>
      </div>
      {openItem && <ItemOverlay item={openItem} onClose={() => setOpenItem(null)} />}
      {qformOpen && (
        <QuestionForm
          brand={hub.brand ?? {}}
          page={hub.page ?? {}}
          previewMode
          onClose={() => setQformOpen(false)}
        />
      )}
    </div>
  )
}
