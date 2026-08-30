'use client'

import { useLayoutEffect, useRef, useState } from 'react'
import type { Hub } from '@/lib/studio/hub-types'
import { flattenItems, toHubSnapshot } from '@/lib/studio/hub-types'
import { accentStyle } from './hub-theme'
import { HubIcons as I } from './hub-icons'
import CollectionPage from './CollectionPage'
import ItemCover from './ItemCover'
import HubMiniMock from './HubMiniMock'

/** Virtual page width the collection shot renders at — the desktop preview frame width. */
const SHOT_WIDTH = 1080
const RAIL_ROWS = 4

/**
 * The real CollectionPage scaled into the card thumb and cropped to the hero
 * section (nav cropped out — the corners belong to the type chip and status
 * badge). Inert + pointer-events:none: it's a live screenshot, not a page.
 */
function CollectionHeroShot({ hub }: { hub: Hub }) {
  const cropRef = useRef<HTMLDivElement | null>(null)
  const pageRef = useRef<HTMLDivElement | null>(null)
  const [scale, setScale] = useState(0.35)
  const [crop, setCrop] = useState(78)

  useLayoutEffect(() => {
    const box = cropRef.current
    const page = pageRef.current
    if (!box || !page) return
    const measure = () => {
      if (box.clientWidth > 0) setScale(box.clientWidth / SHOT_WIDTH)
      const nav = page.querySelector<HTMLElement>('.gnav')
      if (nav) setCrop(nav.offsetHeight)
    }
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(box)
    return () => ro.disconnect()
  }, [])

  return (
    <div className="mock mcover mcshot" aria-hidden="true">
      <div className="mcshot-crop" ref={cropRef}>
        <div
          className="mcshot-page"
          ref={(el) => {
            pageRef.current = el
            el?.setAttribute('inert', '') // React 18 has no inert prop
          }}
          style={{ width: SHOT_WIDTH, transform: `scale(${scale}) translateY(-${crop}px)` }}
        >
          <CollectionPage snapshot={toHubSnapshot(hub)} />
        </div>
      </div>
    </div>
  )
}

/**
 * Card thumbnail for a hub. Once the hub has saved content it becomes a
 * cover of the actual inside: collections get a scaled screenshot of the
 * real hero section; stacks get a miniature player — topic rail plus the
 * first item's cover (via ItemCover's thumbnail resolution), branded with
 * the hub accent. Hubs without content keep the generic layout sketch.
 * Purely decorative: the card body carries the accessible name and counts.
 */
export default function HubCoverPreview({ hub }: { hub: Hub }) {
  const items = flattenItems(hub.content)

  // Booth hubs have no items of their own — a mini landing once buttons exist.
  if (hub.layout === 'booth') {
    const buttons = (hub.content?.buttons ?? []).filter((b) => b.label?.trim())
    if (buttons.length === 0) return <HubMiniMock layout="booth" />
    return (
      <div className="mock mbooth mcover" style={accentStyle(hub.brand)} aria-hidden="true">
        <div className="mbtop">
          <i style={{ width: 20 }} />
          {buttons.slice(0, 3).map((b) => (
            <i key={b.id} style={{ width: 12, marginLeft: b === buttons[0] ? 'auto' : undefined }} />
          ))}
        </div>
        <div className="mbhero">
          <i className="h1" />
          <i className="h2" />
          <div className="mbctas">
            {buttons.slice(0, 3).map((b, i) => (
              <span key={b.id} className={i === 0 ? 'hot' : ''} />
            ))}
          </div>
        </div>
      </div>
    )
  }

  if (items.length === 0) return <HubMiniMock layout={hub.layout} />

  if (hub.layout === 'collection') return <CollectionHeroShot hub={hub} />

  const topics = (hub.content?.topics ?? []).filter((tp) => (tp.videos ?? []).length > 0)
  const rail = topics.length > RAIL_ROWS ? topics.slice(0, RAIL_ROWS - 1) : topics
  const more = topics.length - rail.length
  const first = items[0]
  const playable =
    first.content_type === 'video' || first.content_type === 'embed' || first.source === 'demo'
  return (
    <div className="mock mcover mcstk" style={accentStyle(hub.brand)} aria-hidden="true">
      <div className="mcrail">
        {rail.map((tp, i) => (
          <span key={tp.id} className={`mcrow ${i === 0 ? 'hot' : ''}`}>{tp.name}</span>
        ))}
        {more > 0 && <span className="mcmore">+{more}</span>}
      </div>
      <div className="mcpane">
        <ItemCover item={first} iconSize={16} />
        {playable && <span className="mcplay">{I.play(10)}</span>}
        <span className="mctitle">{first.title}</span>
      </div>
    </div>
  )
}
