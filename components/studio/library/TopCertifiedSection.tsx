'use client'

import type { TFunction } from 'i18next'
import type { OrgLibraryItem, OrgItemStats } from '@/lib/studio/org-library-service'
import type { CertifiedScore } from '@/lib/studio/org-library-score'
import OrgAssetCard, { type OrgAssetCardProps } from './OrgAssetCard'

// "Top certified this quarter" — the ranked row on the Shared assets root.
// The parent ranks (certifiedScore over the picked window) and passes the top
// entries; the first card is featured and shows the score breakdown.

export interface RankedEntry {
  item: OrgLibraryItem
  stats?: OrgItemStats
  score: CertifiedScore
  folderName: string | null
}

export default function TopCertifiedSection({
  entries,
  t,
  onSeeAll,
  cardProps,
}: {
  entries: RankedEntry[]
  t: TFunction
  onSeeAll: () => void
  /** Shared card handlers/context from the orchestrator. */
  cardProps: Omit<OrgAssetCardProps, 'item' | 'stats' | 'score' | 'folderName' | 'featured' | 'canRate' | 't'> & {
    canRateItem: (item: OrgLibraryItem) => boolean
  }
}) {
  if (entries.length === 0) return null
  const { canRateItem, ...rest } = cardProps

  return (
    <section>
      <div className="flex items-baseline gap-3 mt-7 mb-3.5 flex-wrap">
        <h2 className="text-[17px] font-extrabold tracking-tight m-0">{t('orgLibrary.top.title')}</h2>
        <span className="text-[12.5px]" style={{ color: 'var(--text-dim)' }}>{t('orgLibrary.top.subtitle')}</span>
        <div className="flex-1" />
        <button
          onClick={onSeeAll}
          className="text-[13px] font-bold bg-transparent border-0 cursor-pointer p-0"
          style={{ color: 'var(--primary-ink)' }}
        >
          {t('orgLibrary.top.seeAll')}
        </button>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 items-start">
        {entries.map((e, i) => (
          <OrgAssetCard
            key={e.item.id}
            item={e.item}
            stats={e.stats}
            score={e.score}
            folderName={e.folderName}
            featured={i === 0}
            canRate={canRateItem(e.item)}
            t={t}
            {...rest}
          />
        ))}
      </div>
    </section>
  )
}
