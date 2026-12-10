'use client'

import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { Hub } from '@/lib/studio/hub-types'
import type { HubEngagement } from '@/lib/studio/hub-service'
import Menu, { type MenuItem } from '@/components/ui/Menu'
import HubTile, { type HubTileActions } from './HubTile'
import { HubIcons as I } from './hub-icons'
import SharedHubsMeter from '@/components/cloud/SharedHubsMeter'

export type HubTab = 'my' | 'team' | 'shared' | 'archived'
type ViewMode = 'grid' | 'list'
type LayoutFilter = 'all' | 'stack' | 'collection' | 'booth'
type StatusFilter = 'all' | 'live' | 'draft'
type SortMode = 'recent' | 'name'

export interface HubRow {
  hub: Hub
  ownerName: string
  readOnly?: boolean
  sharedBadge?: boolean
  timeMode?: 'edited' | 'shared' | 'archived'
  /** This hub is the one the booth player currently shows (single-active). */
  onBooth?: boolean
}

export default function HubsList({
  tab,
  onTab,
  rows,
  counts,
  engagement,
  onCreate,
  buildActions,
}: {
  tab: HubTab
  onTab: (tab: HubTab) => void
  rows: HubRow[]
  counts: Record<HubTab, number>
  engagement: Map<string, HubEngagement>
  onCreate: () => void
  buildActions: (row: HubRow) => HubTileActions
}) {
  const { t } = useTranslation()
  const [view, setView] = useState<ViewMode>('grid')
  const [query, setQuery] = useState('')
  const [layoutFilter, setLayoutFilter] = useState<LayoutFilter>('all')
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all')
  const [sort, setSort] = useState<SortMode>('recent')

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    let out = rows
    if (q) out = out.filter((r) => r.hub.name.toLowerCase().includes(q))
    if (layoutFilter !== 'all') out = out.filter((r) => r.hub.layout === layoutFilter)
    if (statusFilter !== 'all') out = out.filter((r) => r.hub.status === statusFilter)
    out = [...out]
    if (sort === 'name') out.sort((a, b) => a.hub.name.localeCompare(b.hub.name))
    else out.sort((a, b) => Date.parse(b.hub.updated_at) - Date.parse(a.hub.updated_at))
    return out
  }, [rows, query, layoutFilter, statusFilter, sort])

  const filterActive = layoutFilter !== 'all' || statusFilter !== 'all'
  const filterItems: MenuItem[] = [
    { label: `${layoutFilter === 'all' ? '✓ ' : ''}${t('contentHub.list.filterAll')}`, onSelect: () => { setLayoutFilter('all'); setStatusFilter('all') } },
    { label: `${layoutFilter === 'stack' ? '✓ ' : ''}${t('contentHub.list.filterStack')}`, onSelect: () => setLayoutFilter('stack') },
    { label: `${layoutFilter === 'collection' ? '✓ ' : ''}${t('contentHub.list.filterCollection')}`, onSelect: () => setLayoutFilter('collection') },
    { label: `${layoutFilter === 'booth' ? '✓ ' : ''}${t('contentHub.list.filterBooth')}`, onSelect: () => setLayoutFilter('booth') },
    { label: `${statusFilter === 'live' ? '✓ ' : ''}${t('contentHub.list.filterLive')}`, onSelect: () => setStatusFilter(statusFilter === 'live' ? 'all' : 'live') },
    { label: `${statusFilter === 'draft' ? '✓ ' : ''}${t('contentHub.list.filterDraft')}`, onSelect: () => setStatusFilter(statusFilter === 'draft' ? 'all' : 'draft') },
  ]

  const TABS: { key: HubTab; label: string }[] = [
    { key: 'my', label: t('contentHub.list.tabMy') },
    { key: 'team', label: t('contentHub.list.tabTeam') },
    { key: 'shared', label: t('contentHub.list.tabShared') },
    { key: 'archived', label: t('contentHub.list.tabArchived') },
  ]

  const emptyKey =
    tab === 'my' ? 'emptyMy' : tab === 'team' ? 'emptyTeam' : tab === 'shared' ? 'emptyShared' : 'emptyArchived'

  return (
    <main className="shell">
      <div className="head">
        <div>
          <span className="eyebrow">{t('contentHub.list.eyebrow')}</span>
          <h1 className="h1">{t('contentHub.list.title')}</h1>
          <p className="sub">{t('contentHub.list.subtitle')}</p>
          <SharedHubsMeter />
        </div>
        <div className="f1" />
        <button className="btn btnp" onClick={onCreate}>
          {I.plus()}
          {t('contentHub.list.createHub')}
        </button>
      </div>

      <div className="tabs" role="tablist">
        {TABS.map(({ key, label }) => (
          <button key={key} role="tab" aria-selected={tab === key} className={`tab ${tab === key ? 'on' : ''}`} onClick={() => onTab(key)}>
            {label} <span className="tcount">{counts[key]}</span>
          </button>
        ))}
      </div>

      <div className="toolbar">
        <label className="search">
          {I.search()}
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t('contentHub.list.searchPlaceholder')}
            aria-label={t('contentHub.list.searchPlaceholder')}
          />
        </label>
        <Menu
          align="start"
          trigger={<button className={`iconbtn ${filterActive ? 'on' : ''}`} title={t('contentHub.list.filter')}>{I.filter()}</button>}
          items={filterItems}
        />
        <div className="f1" />
        <button
          className={`iconbtn ${sort === 'name' ? 'on' : ''}`}
          onClick={() => setSort(sort === 'recent' ? 'name' : 'recent')}
          title={t(sort === 'recent' ? 'contentHub.list.sortRecent' : 'contentHub.list.sortName')}
        >
          {I.sort()}
        </button>
        <div className="vtog">
          <button className={`vbtn ${view === 'list' ? 'on' : ''}`} onClick={() => setView('list')} title={t('contentHub.list.listView')}>{I.list()}</button>
          <button className={`vbtn ${view === 'grid' ? 'on' : ''}`} onClick={() => setView('grid')} title={t('contentHub.list.gridView')}>{I.grid()}</button>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="hempty">
          <span style={{ color: 'var(--text-dim)' }}>{hubGlyph()}</span>
          <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--text)' }}>{t(`contentHub.list.${emptyKey}`)}</div>
          {tab === 'my' && !query && (
            <button className="btn btnp" onClick={onCreate} style={{ marginTop: 6 }}>
              {I.plus()}
              {t('contentHub.list.createHub')}
            </button>
          )}
        </div>
      ) : (
        <div className={`hubs ${view}`}>
          {filtered.map((row) => (
            <HubTile
              key={row.hub.id}
              hub={row.hub}
              list={view === 'list'}
              ownerName={row.ownerName}
              readOnly={row.readOnly}
              sharedBadge={row.sharedBadge}
              timeMode={row.timeMode}
              onBooth={row.onBooth}
              engagement={engagement.get(row.hub.id)}
              actions={buildActions(row)}
            />
          ))}
        </div>
      )}
    </main>
  )
}

function hubGlyph() {
  return (
    <svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 3 3 8l9 5 9-5-9-5Z" /><path d="m3 13 9 5 9-5" />
    </svg>
  )
}
