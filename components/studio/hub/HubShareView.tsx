'use client'

import { useRef, useState } from 'react'
import { supabase } from '@/lib/supabase'
import type { HubItem } from '@/lib/studio/hub-types'
import { logShareEvent } from '@/lib/studio/share-service'
import type { ResolvedShare } from '@/lib/studio/share-types'
import CollectionPage from './CollectionPage'
import StackPlayerPage from './StackPlayerPage'
import ItemOverlay, { opensExternally } from './ItemOverlay'

/**
 * Public renderer for a hub share (/s?token=…). Collections render the fully
 * branded landing page edge-to-edge (it carries its own nav); stacks render
 * the guided player — booth mode when the hub is booth-enabled and the link
 * carries ?booth=1 (kiosk displays). Booth lead capture writes a
 * `lead_capture` share event with the viewer's email.
 */
export default function HubShareView({
  resolved,
  boothParam,
  onItemView,
}: {
  resolved: ResolvedShare
  boothParam: boolean
  onItemView: (index: number) => void
}) {
  const snapshot = resolved.share.hub_snapshot!
  const [openItem, setOpenItem] = useState<HubItem | null>(null)
  const counter = useRef(0)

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

  if (snapshot.layout === 'collection') {
    const newTab = snapshot.brand?.content_open_mode === 'newtab'
    const open = (item: HubItem) => {
      counter.current += 1
      onItemView(counter.current)
      if (!item.url) return
      if (newTab || opensExternally(item)) window.open(item.url, '_blank', 'noopener')
      else setOpenItem(item)
    }
    return (
      <div className="hub-app" style={{ minHeight: '100vh', background: '#fff' }}>
        <CollectionPage snapshot={snapshot} onOpenItem={open} />
        {openItem && <ItemOverlay item={openItem} onClose={() => setOpenItem(null)} />}
      </div>
    )
  }

  const mode = snapshot.booth_enabled && boothParam ? 'booth' : 'guided'
  return (
    <div className="hub-app" style={{ minHeight: '100vh', background: 'var(--bg)' }}>
      <StackPlayerPage
        snapshot={snapshot}
        mode={mode}
        viewedKey={resolved.share.id}
        onItemView={onItemView}
        onLeadCapture={mode === 'booth' ? captureLead : undefined}
      />
    </div>
  )
}
