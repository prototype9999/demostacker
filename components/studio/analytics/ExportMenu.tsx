'use client'

import { useTranslation } from 'react-i18next'
import Menu from '@/components/ui/Menu'
import type { ShareDetail } from '@/lib/studio/share-types'
import { exportActivityCsv, exportVisitsCsv } from './exports'

/** "Export" dropdown on the share-detail view: visits summary or full log. */
export default function ExportMenu({ detail, onExported }: { detail: ShareDetail; onExported?: () => void }) {
  const { t } = useTranslation()
  return (
    <Menu
      trigger={
        <button
          className="inline-flex items-center gap-2"
          style={{
            fontSize: 13, fontWeight: 700, color: 'var(--text)', padding: '9px 14px',
            borderRadius: 'var(--r-md)', border: '1px solid var(--border)', background: 'var(--panel)', cursor: 'pointer',
          }}
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
            <polyline points="7 10 12 15 17 10" />
            <line x1="12" y1="15" x2="12" y2="3" />
          </svg>
          {t('share.exportMenu')}
        </button>
      }
      items={[
        {
          label: t('share.exportVisitsCsv'),
          onSelect: () => {
            exportVisitsCsv(detail)
            onExported?.()
          },
        },
        {
          label: t('share.exportActivityCsv'),
          onSelect: () => {
            exportActivityCsv(detail)
            onExported?.()
          },
        },
      ]}
    />
  )
}
