'use client'

import { type ReactNode } from 'react'
import { usePathname } from 'next/navigation'
import StudioRail from '@/components/studio/StudioRail'
import { DashboardDataProvider } from '@/components/studio/home/DashboardData'

/**
 * Studio chrome: the home-dashboard rail beside every Studio page except the
 * full-bleed editors, which keep the whole frame.
 */
export default function StudioShell({ children }: { children: ReactNode }) {
  const path = usePathname().replace(/\/$/, '') || '/'
  const editor = path.startsWith('/studio/edit')
  const welcome = path.startsWith('/studio/welcome')
  const home = path === '/studio'

  return (
    <DashboardDataProvider>
      <div className={`flex h-full min-h-0 ${editor || welcome ? '' : 'flex-wrap'}`} style={{ background: 'var(--bg)' }}>
        {editor || welcome ? null : <StudioRail />}
        <div
          className={editor ? 'min-w-0 h-full flex-1 overflow-hidden' : 'min-w-0 h-full flex-1 overflow-auto'}
          style={{
            flex: '999 1 560px',
            background: home ? 'var(--panel-2)' : 'var(--bg)',
          }}
        >
          {children}
        </div>
      </div>
    </DashboardDataProvider>
  )
}
