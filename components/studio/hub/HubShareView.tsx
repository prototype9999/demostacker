'use client'

import { useMemo, useRef, useState } from 'react'
import { supabase } from '@/lib/supabase'
import type { HubItem } from '@/lib/studio/hub-types'
import { flattenItems, flattenQaItems } from '@/lib/studio/hub-types'
import { logShareEvent } from '@/lib/studio/share-service'
import type { ResolvedShare } from '@/lib/studio/share-types'
import type { ShareTracker } from '@/lib/studio/use-share-tracker'
import CollectionPage from './CollectionPage'
import StackPlayerPage from './StackPlayerPage'
import ItemOverlay, { opensExternally } from './ItemOverlay'

/** Content kinds that count as a "download" for analytics purposes. */
const DOWNLOAD_KINDS = new Set(['pdf', 'slides'])

/**
 * Public renderer for a hub share (/s?token=…). Collections render the fully
 * branded landing page edge-to-edge (it carries its own nav); stacks render
 * the guided player — booth mode when the hub is booth-enabled and the link
 * carries ?booth=1 (kiosk displays). Booth lead capture writes a
 * `lead_capture` share event with the viewer's email. Every viewer action is
 * reported to the share tracker so Analytics can rank content by attention
 * and replay the visit step-by-step.
 */
export default function HubShareView({
  resolved,
  boothParam,
  tracker,
}: {
  resolved: ResolvedShare
  boothParam: boolean
  tracker: ShareTracker
}) {
  const snapshot = resolved.share.hub_snapshot!
  const [openItem, setOpenItem] = useState<HubItem | null>(null)
  const seenItems = useRef<Set<string>>(new Set())
  const totalItems = useMemo(
    () => flattenItems(snapshot.content).length + flattenQaItems(snapshot.content).length,
    [snapshot],
  )

  // Collections have no linear "end" — completion = having opened every item.
  const markSeen = (item: HubItem) => {
    seenItems.current.add(item.id)
    if (totalItems > 0 && seenItems.current.size >= totalItems) tracker.trackComplete()
  }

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
      const external = newTab || opensExternally(item)
      tracker.trackItemOpen(item, { mode: external ? 'newtab' : 'overlay' })
      if (DOWNLOAD_KINDS.has(item.content_type ?? '')) tracker.trackDownload(item, item.content_type)
      markSeen(item)
      if (!item.url) return
      if (external) window.open(item.url, '_blank', 'noopener')
      else setOpenItem(item)
    }
    const close = () => {
      tracker.setCurrentItem(null)
      setOpenItem(null)
    }
    return (
      <div className="hub-app" style={{ minHeight: '100vh', background: '#fff' }}>
        <CollectionPage snapshot={snapshot} onOpenItem={open} onCtaClick={tracker.trackCta} />
        {openItem && (
          <ItemOverlay
            item={openItem}
            onClose={close}
            onProgress={(fraction) => tracker.trackItemProgress(openItem, fraction)}
          />
        )}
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
        onItemView={(index, item, topic) => {
          if (!item) return
          tracker.trackItemOpen(item, topic ? { topic_id: topic.id, topic_name: topic.name } : undefined)
          if (DOWNLOAD_KINDS.has(item.content_type ?? '')) tracker.trackDownload(item, item.content_type)
          markSeen(item)
        }}
        onItemProgress={tracker.trackItemProgress}
        onCompleted={tracker.trackComplete}
        onLeadCapture={mode === 'booth' ? captureLead : undefined}
      />
    </div>
  )
}
