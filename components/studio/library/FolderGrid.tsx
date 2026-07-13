'use client'

import type { TFunction } from 'i18next'
import type { OrgFolder } from '@/lib/studio/org-library-service'
import { CertifiedShieldIcon } from './asset-visuals'

// The "Folders" section of the Shared assets root: one card per admin-managed
// folder with item + certified counts, plus a dashed New-folder card for admins.

export interface FolderCounts {
  items: number
  certified: number
}

export default function FolderGrid({
  folders,
  counts,
  isAdmin,
  t,
  onOpen,
  onNewFolder,
}: {
  folders: OrgFolder[]
  counts: Map<string, FolderCounts>
  isAdmin: boolean
  t: TFunction
  onOpen: (folder: OrgFolder) => void
  onNewFolder: () => void
}) {
  return (
    <section>
      <div className="flex items-baseline gap-3 mt-1 mb-3.5">
        <h2 className="text-[17px] font-extrabold tracking-tight m-0">{t('orgLibrary.folders.title')}</h2>
        <span className="text-[12.5px]" style={{ color: 'var(--text-dim)' }}>{t('orgLibrary.folders.subtitle')}</span>
      </div>
      {folders.length === 0 && !isAdmin && (
        <div className="rounded-xl p-8 text-center" style={{ border: '1px dashed var(--border)', color: 'var(--text-muted)' }}>
          <p className="m-0">{t('orgLibrary.folders.emptyNone')}</p>
        </div>
      )}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
        {folders.map((f) => {
          const c = counts.get(f.id) ?? { items: 0, certified: 0 }
          return (
            <button
              key={f.id}
              onClick={() => onOpen(f)}
              className="flex items-center gap-3 text-left px-4 py-3.5 rounded-xl cursor-pointer"
              style={{ background: 'var(--panel)', border: '1px solid var(--border)', boxShadow: 'var(--sh-sm)' }}
            >
              <span
                className="w-[42px] h-[42px] grid place-items-center rounded-xl flex-shrink-0"
                style={{ background: 'var(--primary-soft)', color: 'var(--primary-ink)' }}
              >
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M3 7a2 2 0 0 1 2-2h4l2 2.5h8a2 2 0 0 1 2 2V17a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7Z" />
                </svg>
              </span>
              <span className="flex-1 min-w-0">
                <span className="block text-[14.5px] font-bold tracking-tight truncate">{f.name}</span>
                <span className="flex items-center gap-1.5 text-xs mt-0.5" style={{ color: 'var(--text-dim)' }}>
                  <span style={{ fontFamily: 'var(--font-mono)' }}>{c.items}</span>
                  <span>{t('orgLibrary.folders.items', { count: c.items })}</span>
                  <span style={{ color: 'var(--border)' }}>·</span>
                  <span className="inline-flex items-center gap-1 font-bold" style={{ color: 'var(--text-muted)' }}>
                    <CertifiedShieldIcon />
                    <span style={{ fontFamily: 'var(--font-mono)' }}>{c.certified}</span> {t('orgLibrary.folders.certified', { count: c.certified })}
                  </span>
                </span>
              </span>
              <span style={{ color: 'var(--text-dim)' }}>›</span>
            </button>
          )
        })}
        {isAdmin && (
          <button
            onClick={onNewFolder}
            className="flex items-center justify-center gap-2 px-4 py-3.5 rounded-xl text-[13.5px] font-bold cursor-pointer"
            style={{ background: 'var(--surface)', border: '1px dashed var(--border)', color: 'var(--text-muted)' }}
          >
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 5v14M5 12h14" />
            </svg>
            {t('orgLibrary.bar.newFolder')}
          </button>
        )}
      </div>
    </section>
  )
}
