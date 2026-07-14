'use client'

/* eslint-disable @next/next/no-img-element */
import type { Hub } from '@/lib/studio/hub-types'
import { flattenItems } from '@/lib/studio/hub-types'
import { accentStyle, brandInitial } from './hub-theme'
import { HubIcons as I } from './hub-icons'
import ItemCover from './ItemCover'
import HubMiniMock from './HubMiniMock'

const GRID_TILES = 6
const RAIL_ROWS = 4

/**
 * Card thumbnail for a hub. Once the hub has saved content it becomes a
 * miniature cover of the actual inside — the hub's brand accent, logo and
 * real item covers (via ItemCover's thumbnail resolution) arranged like the
 * buyer-facing page. Hubs without content keep the generic layout sketch.
 * Purely decorative: the card body carries the accessible name and counts.
 */
export default function HubCoverPreview({ hub }: { hub: Hub }) {
  const items = flattenItems(hub.content)
  if (items.length === 0) return <HubMiniMock layout={hub.layout} />

  const brand = hub.brand ?? {}
  const acc = accentStyle(brand)
  const brandName = brand.brand_name || hub.name

  if (hub.layout === 'collection') {
    const tiles = items.slice(0, GRID_TILES)
    return (
      <div className="mock mcover mccoll" style={acc} aria-hidden="true">
        {/* Corners are owned by the type chip + status badge — brand sits centered. */}
        <div className="mchd">
          <span className="mcmark">
            {brand.logo_url ? <img src={brand.logo_url} alt="" /> : brandInitial(brandName)}
          </span>
          <span className="mcbrand">{brandName}</span>
        </div>
        <div className="mcgrid">
          {tiles.map((it) => (
            <span className="mctile" key={it.id}>
              <ItemCover item={it} iconSize={13} />
            </span>
          ))}
          {Array.from({ length: GRID_TILES - tiles.length }).map((_, i) => (
            <span className="mctile ghost" key={`ghost-${i}`} />
          ))}
        </div>
      </div>
    )
  }

  const topics = (hub.content?.topics ?? []).filter((tp) => (tp.videos ?? []).length > 0)
  const rail = topics.length > RAIL_ROWS ? topics.slice(0, RAIL_ROWS - 1) : topics
  const more = topics.length - rail.length
  const first = items[0]
  const playable =
    first.content_type === 'video' || first.content_type === 'embed' || first.source === 'demo'
  return (
    <div className="mock mcover mcstk" style={acc} aria-hidden="true">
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
