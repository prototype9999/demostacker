'use client'

import { useMemo, useState } from 'react'
import type { TFunction } from 'i18next'
import type { OrgFolder, OrgLibraryItem, OrgItemStats } from '@/lib/studio/org-library-service'
import { certifiedScore, type ScoreWindow } from '@/lib/studio/org-library-score'
import type { AssetKind } from '@/lib/studio/types'
import { CertifiedShieldIcon } from './asset-visuals'
import OrgAssetCard, { type OrgAssetCardProps } from './OrgAssetCard'

// Browsing a folder (or the virtual "all certified" view): breadcrumb, filter
// chips with counts, search, Top rated / Recent / Most used sort, cards grid.
// Admins additionally get Manage folder / Add content and per-card Certify.

type TypeChip = 'all' | 'certified' | 'demo' | AssetKind
type FolderSort = 'top' | 'recent' | 'used'

export default function FolderView({
  folder,
  certifiedOnly,
  items,
  stats,
  orgMaxHubs,
  window,
  isAdmin,
  t,
  onBack,
  onManageFolder,
  onAddContent,
  cardProps,
}: {
  /** null = the virtual "all certified" browse (See all certified →). */
  folder: OrgFolder | null
  /** Preset the Certified chip (virtual view). */
  certifiedOnly?: boolean
  /** Pre-filtered by the parent to this folder (or all certified), listed+certified only. */
  items: OrgLibraryItem[]
  stats: Map<string, OrgItemStats>
  orgMaxHubs: number
  window: ScoreWindow
  isAdmin: boolean
  t: TFunction
  onBack: () => void
  onManageFolder?: (folder: OrgFolder) => void
  onAddContent?: () => void
  cardProps: Omit<OrgAssetCardProps, 'item' | 'stats' | 'score' | 'folderName' | 'featured' | 'canRate' | 'orgMaxHubs' | 't'> & {
    canRateItem: (item: OrgLibraryItem) => boolean
  }
}) {
  const [chip, setChip] = useState<TypeChip>(certifiedOnly ? 'certified' : 'all')
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState<FolderSort>('top')

  const chipCounts = useMemo(() => {
    const c: Record<TypeChip, number> = { all: items.length, certified: 0, demo: 0, video: 0, image: 0, slides: 0, pdf: 0 }
    for (const it of items) {
      if (it.status === 'certified') c.certified++
      c[it.snapshot.type]++
    }
    return c
  }, [items])

  const CHIPS: { key: TypeChip; label: string; icon?: boolean }[] = [
    { key: 'all', label: t('orgLibrary.filters.all') },
    { key: 'certified', label: t('orgLibrary.filters.certified'), icon: true },
    { key: 'demo', label: t('orgLibrary.filters.demos') },
    { key: 'video', label: t('orgLibrary.filters.videos') },
    ...(chipCounts.image > 0 || chip === 'image'
      ? [{ key: 'image' as const, label: t('orgLibrary.filters.images') }]
      : []),
    { key: 'slides', label: t('orgLibrary.filters.slides') },
    { key: 'pdf', label: t('orgLibrary.filters.pdfs') },
  ]

  const SORTS: { key: FolderSort; label: string }[] = [
    { key: 'top', label: t('orgLibrary.filters.sortTop') },
    { key: 'recent', label: t('orgLibrary.filters.sortRecent') },
    { key: 'used', label: t('orgLibrary.filters.sortUsed') },
  ]

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase()
    let list = items.filter((it) => {
      if (chip === 'certified' && it.status !== 'certified') return false
      if (chip !== 'all' && chip !== 'certified' && it.snapshot.type !== chip) return false
      if (!q) return true
      const s = it.snapshot
      return (
        s.name.toLowerCase().includes(q) ||
        (s.description ?? '').toLowerCase().includes(q) ||
        (s.tags ?? []).some((tag) => tag.toLowerCase().includes(q)) ||
        (it.submitter_name ?? '').toLowerCase().includes(q)
      )
    })
    if (sort === 'top') {
      list = [...list].sort(
        (a, b) =>
          (certifiedScore(stats.get(b.id), orgMaxHubs, window).score ?? -1) -
          (certifiedScore(stats.get(a.id), orgMaxHubs, window).score ?? -1),
      )
    } else if (sort === 'used') {
      list = [...list].sort((a, b) => (stats.get(b.id)?.hubCount ?? 0) - (stats.get(a.id)?.hubCount ?? 0))
    }
    return list // 'recent' keeps created_at-desc from the service
  }, [items, chip, query, sort, stats, orgMaxHubs, window])

  const { canRateItem, ...rest } = cardProps

  return (
    <div>
      {/* Breadcrumb + admin actions */}
      <div className="flex items-center gap-2.5 mb-4 flex-wrap">
        <button
          onClick={onBack}
          className="text-[13.5px] font-bold bg-transparent border-0 cursor-pointer p-0"
          style={{ color: 'var(--primary-ink)' }}
        >
          {t('library.tabShared')}
        </button>
        <span style={{ color: 'var(--text-dim)' }}>›</span>
        <span className="text-[13.5px] font-bold">{folder ? folder.name : t('orgLibrary.filters.certified')}</span>
        <div className="flex-1" />
        {isAdmin && folder && onManageFolder && (
          <button
            onClick={() => onManageFolder(folder)}
            className="px-3.5 py-2 rounded-lg text-[13px] font-bold"
            style={{ background: 'var(--surface)', color: 'var(--text)', border: '1px solid var(--border)' }}
          >
            {t('orgLibrary.folders.manageFolder')}
          </button>
        )}
        {isAdmin && onAddContent && (
          <button
            onClick={onAddContent}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-[13px] font-bold text-white"
            style={{ background: '#FA7A05' }}
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 16V4M7 9l5-5 5 5M5 20h14" />
            </svg>
            {t('orgLibrary.folders.addContent')}
          </button>
        )}
      </div>

      {/* Toolbar */}
      <div className="flex items-center gap-3 mb-4 flex-wrap">
        <div className="inline-flex gap-1.5 flex-wrap">
          {CHIPS.map((c) => {
            const on = chip === c.key
            return (
              <button
                key={c.key}
                onClick={() => setChip(c.key)}
                className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-full"
                style={{
                  color: on ? '#fff' : 'var(--text-muted)',
                  background: on ? '#FA7A05' : 'var(--surface)',
                  border: `1px solid ${on ? '#FA7A05' : 'var(--border)'}`,
                }}
              >
                {c.icon && <CertifiedShieldIcon size={12} />}
                {c.label}
                <span className="text-[11px]" style={{ fontFamily: 'var(--font-mono)', opacity: 0.7 }}>
                  {chipCounts[c.key]}
                </span>
              </button>
            )
          })}
        </div>
        <div className="flex-1" />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t('orgLibrary.filters.searchFolder')}
          className="text-[13px] px-3 py-2 rounded-lg min-w-[190px]"
          style={{ background: 'var(--surface)', border: '1px solid var(--border)', color: 'var(--text)' }}
        />
        <div
          className="inline-flex gap-0.5 p-1 rounded-full"
          style={{ background: 'var(--surface)', border: '1px solid var(--border)' }}
        >
          {SORTS.map((s) => {
            const on = sort === s.key
            return (
              <button
                key={s.key}
                onClick={() => setSort(s.key)}
                className="text-[12.5px] font-semibold px-3 py-1.5 rounded-full"
                style={{ color: on ? '#fff' : 'var(--text-muted)', background: on ? '#FA7A05' : 'transparent' }}
              >
                {s.label}
              </button>
            )
          })}
        </div>
      </div>

      {/* Grid */}
      {visible.length === 0 ? (
        <div className="rounded-xl p-10 text-center" style={{ border: '1px dashed var(--border)', color: 'var(--text-muted)' }}>
          <p>{t('orgLibrary.folders.empty')}</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 items-start">
          {visible.map((it) => (
            <OrgAssetCard
              key={it.id}
              item={it}
              stats={stats.get(it.id)}
              score={null}
              orgMaxHubs={orgMaxHubs}
              canRate={canRateItem(it)}
              t={t}
              {...rest}
            />
          ))}
        </div>
      )}
    </div>
  )
}
