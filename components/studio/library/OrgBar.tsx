'use client'

import type { TFunction } from 'i18next'
import { CertifiedShieldIcon } from './asset-visuals'

// The bar atop the Shared assets tab: "Shared with everyone at {org}" +
// role-dependent actions — creators submit content / request folders, admins
// open the certification queue and create folders.

export default function OrgBar({
  orgName,
  isAdmin,
  canSubmit,
  pendingCount,
  t,
  onOpenQueue,
  onNewFolder,
  onSubmitContent,
  onRequestFolder,
}: {
  orgName: string
  isAdmin: boolean
  /** Creator-tier (canCreate) — shows the submit CTA for non-admins. */
  canSubmit: boolean
  pendingCount: number
  t: TFunction
  onOpenQueue: () => void
  onNewFolder: () => void
  onSubmitContent: () => void
  onRequestFolder: () => void
}) {
  return (
    <div
      className="flex items-center gap-3.5 px-4 py-3 mb-6 rounded-xl flex-wrap"
      style={{ background: 'var(--surface)', border: '1px solid var(--border)' }}
    >
      <span
        className="w-9 h-9 grid place-items-center rounded-[11px] flex-shrink-0"
        style={{ background: 'var(--panel)', color: 'var(--text-muted)', boxShadow: 'var(--sh-sm)' }}
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <rect x="4" y="10" width="16" height="10" rx="2" />
          <path d="M8 10V7a4 4 0 0 1 8 0v3" />
        </svg>
      </span>
      <div className="flex-1 min-w-[220px]">
        <div className="text-sm font-bold">{t('orgLibrary.bar.title', { org: orgName })}</div>
        <div className="text-[12.5px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
          {t('orgLibrary.bar.subtitle')}
        </div>
      </div>
      {isAdmin ? (
        <div className="flex items-center gap-2 flex-wrap">
          <button
            onClick={onOpenQueue}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-[13px] font-bold"
            style={{ background: 'var(--surface)', color: 'var(--text)', border: '1px solid var(--border)' }}
          >
            <CertifiedShieldIcon size={14} />
            {t('orgLibrary.bar.certQueue')}
            {pendingCount > 0 && (
              <span
                className="text-[11px] px-1.5 py-px rounded-full"
                style={{ fontFamily: 'var(--font-mono)', background: 'var(--primary-soft)', color: 'var(--primary-ink)' }}
              >
                {pendingCount}
              </span>
            )}
          </button>
          <button
            onClick={onNewFolder}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-[13px] font-bold text-white"
            style={{ background: '#FA7A05' }}
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 5v14M5 12h14" />
            </svg>
            {t('orgLibrary.bar.newFolder')}
          </button>
        </div>
      ) : (
        <div className="flex items-center gap-3 flex-wrap">
          {canSubmit && (
            <button
              onClick={onSubmitContent}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-[13px] font-bold"
              style={{ background: 'var(--surface)', color: 'var(--text)', border: '1px solid var(--border)' }}
            >
              <CertifiedShieldIcon size={14} />
              {t('orgLibrary.bar.submitContent')}
            </button>
          )}
          <button
            onClick={onRequestFolder}
            className="text-[13px] font-bold bg-transparent border-0 cursor-pointer p-0"
            style={{ color: 'var(--primary-ink)' }}
          >
            {t('orgLibrary.bar.requestFolder')}
          </button>
        </div>
      )}
    </div>
  )
}
