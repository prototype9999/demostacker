'use client'

import type { ReactNode } from 'react'
import MarketingNav from './MarketingNav'
import MarketingFooter from './MarketingFooter'

/** Shared public-site chrome: light token scope, sticky nav, footer. */
export default function MarketingShell({ children }: { children: ReactNode }) {
  return (
    <div className="mkt">
      <MarketingNav />
      <div className="mkt-main">{children}</div>
      <MarketingFooter />
    </div>
  )
}
