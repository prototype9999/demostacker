'use client'

import type { HubLayout } from '@/lib/studio/hub-types'

/** Decorative thumbnail sketch of a hub layout (pure CSS, from the design mock). */
export default function HubMiniMock({ layout }: { layout: HubLayout }) {
  if (layout === 'collection') {
    return (
      <div className="mock mgrid">
        <div className="mgtop">
          <i style={{ width: 26 }} />
          <i style={{ width: 14, marginLeft: 'auto' }} />
          <i style={{ width: 14 }} />
        </div>
        <div className="mgbody">
          <span /><span /><span /><span /><span /><span />
        </div>
      </div>
    )
  }
  if (layout === 'booth') {
    return (
      <div className="mock mbooth">
        <div className="mbtop">
          <i style={{ width: 20 }} />
          <i style={{ width: 12, marginLeft: 'auto' }} />
          <i style={{ width: 12 }} />
          <i style={{ width: 12 }} />
        </div>
        <div className="mbhero">
          <i className="h1" />
          <i className="h2" />
          <div className="mbctas"><span className="hot" /><span /></div>
        </div>
      </div>
    )
  }
  return (
    <div className="mock mstack">
      <div className="msbar">
        <i className="hot" />
        <i style={{ width: '80%' }} />
        <i style={{ width: '60%' }} />
        <i style={{ width: '72%' }} />
        <i style={{ width: '50%' }} />
      </div>
      <div className="mspane"><span /></div>
    </div>
  )
}
