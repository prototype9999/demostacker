'use client'

import type { TFunction } from 'i18next'
import type { OrgItemSnapshot, OrgLibraryItem, OrgItemStats } from '@/lib/studio/org-library-service'
import type { CertifiedScore } from '@/lib/studio/org-library-score'
import type { AssetKind } from '@/lib/studio/types'
import Menu, { type MenuItem } from '@/components/ui/Menu'
import {
  CertifiedShieldIcon,
  KIND_COLOR,
  KIND_LABEL,
  KindIcon,
  StarIcon,
  THUMB_PATTERN,
  formatDuration,
} from './asset-visuals'
import ScoreBreakdown from './ScoreBreakdown'

// One org-library content card: type badge + navy Certified pill on the thumb,
// byline with the submitter, the "★ 4.8 (23 ratings) · In 41 hubs" rating row,
// and Share / + Add to hub actions. The featured (top-ranked) card also shows
// the expandable Certified-score breakdown.

/** Cover image for an org item snapshot (assetCoverUrl semantics). */
export function snapshotCoverUrl(snap: OrgItemSnapshot): string | null {
  if (snap.type === 'image') return snap.url ?? null
  return snap.thumb_url ?? null
}

function initials(name: string | null | undefined): string {
  const parts = (name ?? '').trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return '?'
  return parts
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join('')
}

function DemoBadgeIcon() {
  return (
    <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 3 3 8l9 5 9-5-9-5Z" />
      <path d="m3 13 9 5 9-5" />
    </svg>
  )
}

export interface OrgAssetCardProps {
  item: OrgLibraryItem
  stats?: OrgItemStats
  /** Computed by the parent (needs the org max + window); null = no data. */
  score?: CertifiedScore | null
  orgMaxHubs: number
  /** Folder name for the byline (root "Top certified" row). */
  folderName?: string | null
  /** Featured card — renders the score breakdown panel. */
  featured?: boolean
  isAdmin: boolean
  /** False for the submitter's own items (self-rating is blocked server-side too). */
  canRate: boolean
  t: TFunction
  onPreview: (item: OrgLibraryItem) => void
  onShare?: (item: OrgLibraryItem) => void
  onAddToHub: (item: OrgLibraryItem) => void
  onCertify?: (item: OrgLibraryItem) => void
  onRemove?: (item: OrgLibraryItem) => void
  onCopyDemoLink?: (item: OrgLibraryItem) => void
  onRate: (item: OrgLibraryItem, stars: number) => void
}

export default function OrgAssetCard({
  item,
  stats,
  score,
  orgMaxHubs,
  folderName,
  featured,
  isAdmin,
  canRate,
  t,
  onPreview,
  onShare,
  onAddToHub,
  onCertify,
  onRemove,
  onCopyDemoLink,
  onRate,
}: OrgAssetCardProps) {
  const snap = item.snapshot
  const isDemo = snap.type === 'demo'
  const cover = snapshotCoverUrl(snap)
  const certified = item.status === 'certified'

  const kebab: MenuItem[] = [
    { label: t('library.preview'), onSelect: () => onPreview(item) },
    ...(isDemo && onCopyDemoLink
      ? [{ label: t('orgLibrary.card.copyShareLink'), onSelect: () => onCopyDemoLink(item) }]
      : []),
    ...(isAdmin && onCertify && item.status === 'listed'
      ? [{ label: t('orgLibrary.card.certify'), onSelect: () => onCertify(item) }]
      : []),
    ...(isAdmin && onRemove
      ? [{ label: t('orgLibrary.card.remove'), onSelect: () => onRemove(item), danger: true }]
      : []),
  ]

  return (
    <div
      className="rounded-xl overflow-hidden flex flex-col"
      style={{
        background: 'var(--panel)',
        border: `1px solid ${featured ? 'var(--primary-border)' : 'var(--border)'}`,
        boxShadow: 'var(--sh-sm)',
      }}
    >
      {/* Thumb */}
      <button
        onClick={() => onPreview(item)}
        className="relative block aspect-video overflow-hidden cursor-pointer"
        style={{ background: cover ? 'var(--input-bg)' : THUMB_PATTERN }}
        aria-label={t('library.preview')}
      >
        {cover && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={cover} alt={snap.name} loading="lazy" className="absolute inset-0 w-full h-full object-cover" />
        )}
        <span
          className="absolute top-2.5 left-2.5 inline-flex items-center gap-1.5 text-[11px] font-bold px-2 py-1 rounded-full"
          style={{
            background: 'var(--panel)',
            color: isDemo ? 'var(--primary-ink)' : KIND_COLOR[snap.type as AssetKind],
            boxShadow: 'var(--sh-sm)',
          }}
        >
          {isDemo ? <DemoBadgeIcon /> : <KindIcon kind={snap.type as AssetKind} />}
          {isDemo ? t('orgLibrary.card.demo') : t(KIND_LABEL[snap.type as AssetKind])}
        </span>
        {certified && (
          <span
            className="absolute top-2.5 right-2.5 inline-flex items-center gap-1 text-[10.5px] font-extrabold uppercase tracking-[0.05em] px-2 py-1 rounded-full text-white"
            style={{ background: '#14213D' }}
          >
            <CertifiedShieldIcon />
            {t('orgLibrary.card.certified')}
          </span>
        )}
        {snap.type === 'video' && snap.duration ? (
          <span
            className="absolute bottom-2.5 right-2.5 text-[11px] font-bold text-white px-1.5 py-0.5 rounded"
            style={{ background: 'rgba(20,33,61,.78)', fontFamily: 'var(--font-mono)' }}
          >
            {formatDuration(snap.duration)}
          </span>
        ) : null}
      </button>

      {/* Body */}
      <div className="flex flex-col gap-2 p-3.5 flex-1">
        <h3 className="text-[14.5px] font-bold leading-tight truncate" title={snap.name}>{snap.name}</h3>

        <div className="flex items-center gap-1.5 text-xs min-w-0" style={{ color: 'var(--text-muted)' }}>
          <span
            className="w-5 h-5 rounded-full grid place-items-center text-[8.5px] font-extrabold text-white flex-shrink-0"
            style={{ background: 'linear-gradient(150deg,#FA7A05,#E86A00)' }}
          >
            {initials(item.submitter_name)}
          </span>
          <span className="truncate">
            {item.submitter_name ?? '—'}
            {item.submitter_title ? ` · ${item.submitter_title}` : ''}
          </span>
          {folderName && (
            <>
              <span style={{ color: 'var(--border)' }}>·</span>
              <span className="truncate flex-shrink-0">{folderName}</span>
            </>
          )}
        </div>

        {/* Rating row */}
        <div className="flex items-center gap-2 text-xs" style={{ color: 'var(--text-dim)' }}>
          {stats?.ratingAvg != null ? (
            <>
              <span className="inline-flex items-center gap-1 font-extrabold" style={{ color: 'var(--primary-ink)' }}>
                <StarIcon />
                <span className="text-[13px]" style={{ fontFamily: 'var(--font-mono)' }}>{stats.ratingAvg.toFixed(1)}</span>
              </span>
              <span className="font-semibold" style={{ fontFamily: 'var(--font-mono)' }}>
                {t('orgLibrary.card.ratings', { count: stats.ratingCount })}
              </span>
            </>
          ) : (
            <span>{t('orgLibrary.card.notYetRated')}</span>
          )}
          {stats && stats.hubCount > 0 && (
            <>
              <span style={{ color: 'var(--border)' }}>·</span>
              <span>{t('orgLibrary.card.inHubs', { count: stats.hubCount })}</span>
            </>
          )}
        </div>

        {featured && score && (
          <ScoreBreakdown
            score={score}
            orgMaxHubs={orgMaxHubs}
            myRating={stats?.myRating ?? null}
            canRate={canRate}
            cannotRateTitle={t('orgLibrary.card.cannotRateOwn')}
            t={t}
            onRate={(stars) => onRate(item, stars)}
          />
        )}

        {/* Footer */}
        <div className="flex items-center gap-2 pt-2.5 mt-auto" style={{ borderTop: '1px solid var(--border)' }}>
          {isAdmin && onCertify && item.status === 'listed' && (
            <button
              onClick={() => onCertify(item)}
              className="inline-flex items-center gap-1.5 text-xs font-bold px-3 py-1.5 rounded-md text-white"
              style={{ background: '#14213D' }}
            >
              <CertifiedShieldIcon size={12} />
              {t('orgLibrary.card.certify')}
            </button>
          )}
          {!isDemo && onShare && (
            <button
              onClick={() => onShare(item)}
              className="text-xs font-bold px-3 py-1.5 rounded-md"
              style={{ background: 'var(--surface)', color: 'var(--primary-ink)', border: '1px solid var(--primary-border)' }}
            >
              {t('share.share')}
            </button>
          )}
          <button
            onClick={() => onAddToHub(item)}
            className="text-xs font-bold px-3 py-1.5 rounded-md"
            style={{ background: 'var(--surface)', color: 'var(--primary-ink)', border: '1px solid var(--primary-border)' }}
          >
            {t('orgLibrary.card.addToHub')}
          </button>
          <div className="flex-1" />
          <Menu
            trigger={
              <button
                aria-label={t('orgLibrary.card.moreActions')}
                className="grid place-items-center w-7 h-7 rounded-md"
                style={{ background: 'var(--surface)', border: '1px solid var(--border)', color: 'var(--text-dim)' }}
              >
                <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor">
                  <circle cx="5" cy="12" r="1.6" /><circle cx="12" cy="12" r="1.6" /><circle cx="19" cy="12" r="1.6" />
                </svg>
              </button>
            }
            items={kebab}
          />
        </div>
      </div>
    </div>
  )
}
