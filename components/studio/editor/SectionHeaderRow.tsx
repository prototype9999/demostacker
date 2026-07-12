'use client'

import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { SectionMeta } from '@/lib/studio/types'

/**
 * Section header row in a step rail: collapse arrow, inline-renamable name,
 * step count, and a delete button. `section === null` renders the read-only
 * "Ungrouped" variant. Shared by the Standard and Video Mix step lists.
 */
export default function SectionHeaderRow({
  section, count, collapsed, onToggleCollapse, onRename, onDelete,
}: {
  section: SectionMeta | null
  count: number
  collapsed: boolean
  onToggleCollapse: () => void
  onRename: (name: string) => void
  onDelete: () => void
}) {
  const { t } = useTranslation()
  const [renaming, setRenaming] = useState(false)

  return (
    <div className="flex items-center gap-1 px-0.5" style={{ color: 'var(--text-muted)' }}>
      {section ? (
        <>
          <button onClick={onToggleCollapse} className="text-[11px] w-4">{collapsed ? '▸' : '▾'}</button>
          {renaming ? (
            <input
              autoFocus
              defaultValue={section.name}
              onBlur={(e) => { onRename(e.target.value || section.name); setRenaming(false) }}
              onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur() }}
              className="flex-1 px-1 py-0.5 rounded text-[11px]"
              style={{ background: 'var(--input-bg)', color: 'var(--text)', border: '1px solid var(--border)' }}
            />
          ) : (
            <button
              onClick={() => setRenaming(true)}
              className="flex-1 text-left text-[11px] font-bold uppercase tracking-wide truncate"
              style={{ color: 'var(--text-muted)' }}
              title={t('studio.renameSection')}
            >
              {section.name}
            </button>
          )}
          <span className="text-[10px] font-semibold" style={{ color: 'var(--text-dim)' }}>{count}</span>
          <button onClick={onDelete} className="text-xs px-1" title={t('studio.deleteSection')}>✕</button>
        </>
      ) : (
        <div className="flex items-center justify-between w-full">
          <span className="text-[11px] font-bold uppercase tracking-wide" style={{ color: 'var(--text-muted)' }}>{t('studio.ungrouped')}</span>
          <span className="text-[10px] font-semibold" style={{ color: 'var(--text-dim)' }}>{count}</span>
        </div>
      )}
    </div>
  )
}
