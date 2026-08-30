'use client'

import { useTranslation } from 'react-i18next'
import type { Hub } from '@/lib/studio/hub-types'
import { hubItemCount, hubLinkCount } from '@/lib/studio/hub-types'
import type { HubEngagement } from '@/lib/studio/hub-service'
import Menu, { type MenuItem } from '@/components/ui/Menu'
import HubCoverPreview from './HubCoverPreview'
import { HubIcons as I } from './hub-icons'
import { avatarClass, initialsOf, timeAgo } from './hub-theme'

export interface HubTileActions {
  onEdit: () => void
  onPreview: () => void
  onShare: () => void
  onTogglePublish: () => void
  onOpenBooth?: () => void
  /** Jump to this hub's analytics detail; absent until it has an external share link. */
  onAnalytics?: () => void
  menuItems: MenuItem[]
}

export interface HubTileProps {
  hub: Hub
  list?: boolean
  /** Owner display name (resolved from the org roster; self = your profile). */
  ownerName: string
  /** Time prefix variant: edited (default) | shared | archived. */
  timeMode?: 'edited' | 'shared' | 'archived'
  /** This hub is the one the booth player currently shows (single-active). */
  onBooth?: boolean
  engagement?: HubEngagement
  /** Read-only rows (team / shared-with-me) hide publish + edit. */
  readOnly?: boolean
  /** Show the teal "Shared" badge instead of Live/Draft (shared-with-me tab). */
  sharedBadge?: boolean
  actions: HubTileActions
}

function StatusBadge({ hub, sharedBadge }: { hub: Hub; sharedBadge?: boolean }) {
  const { t } = useTranslation()
  if (sharedBadge) return <span className="badge st-shared">{t('contentHub.list.statusShared')}</span>
  if (hub.status === 'live') {
    return (
      <span className="badge st-live">
        <span className="dot" />
        {t('contentHub.list.statusLive')}
      </span>
    )
  }
  return <span className="badge st-draft">{t('contentHub.list.statusDraft')}</span>
}

function TypeChip({ hub }: { hub: Hub }) {
  const { t } = useTranslation()
  const key =
    hub.layout === 'collection'
      ? 'contentHub.list.typeCollection'
      : hub.layout === 'booth'
        ? 'contentHub.list.typeBooth'
        : 'contentHub.list.typeStack'
  return <span className="typechip">{t(key)}</span>
}

function BoothBadge() {
  const { t } = useTranslation()
  // Shown only on the single hub the Booth View currently shows.
  return (
    <span className="boothbadge">
      <span className="dot" />
      {t('contentHub.list.onBooth')}
    </span>
  )
}

function PublishSwitch({ hub, onToggle }: { hub: Hub; onToggle: () => void }) {
  const { t } = useTranslation()
  const on = hub.status === 'live'
  return (
    <span
      className={`pubsw ${on ? 'on' : ''}`}
      onClick={onToggle}
      role="switch"
      aria-checked={on}
      title={t('contentHub.list.publishToggle')}
    >
      <span className={`tglsm ${on ? 'on' : ''}`} />
      {t(on ? 'contentHub.list.publishLive' : 'contentHub.list.publishDraft')}
    </span>
  )
}

function TimeLabel({ hub, mode }: { hub: Hub; mode: HubTileProps['timeMode'] }) {
  const { t } = useTranslation()
  const iso = mode === 'archived' ? hub.archived_at ?? hub.updated_at : hub.updated_at
  const ago = timeAgo(t, iso)
  const key = mode === 'archived' ? 'archivedPrefix' : mode === 'shared' ? 'sharedPrefix' : 'editedPrefix'
  return <>{t(`contentHub.time.${key}`, { time: ago })}</>
}

export default function HubTile(props: HubTileProps) {
  const { hub, list, ownerName, engagement, readOnly, sharedBadge, onBooth, actions, timeMode = 'edited' } = props
  const { t } = useTranslation()
  const items = hubItemCount(hub)
  const links = hubLinkCount(hub)
  const avCls = avatarClass(hub.user_id)

  const counts = (
    <div className="meta">
      {engagement && (
        <span className="mi">{I.views()}<b>{engagement.views}</b> {t('contentHub.list.views', { count: engagement.views })}</span>
      )}
      <span className="mi">{I.items()}<b>{items}</b> {t('contentHub.list.items', { count: items })}</span>
      {list && (
        <span className="mi">{I.link()}<b>{links}</b> {t('contentHub.list.links', { count: links })}</span>
      )}
    </div>
  )

  const owner = (
    <>
      <span className={`avU ${avCls}`}>{initialsOf(ownerName)}</span>
      <div style={{ lineHeight: 1.2, minWidth: 0 }}>
        <div style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--text)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{ownerName}</div>
        <div style={{ fontSize: 11, color: 'var(--text-dim)' }}><TimeLabel hub={hub} mode={timeMode} /></div>
      </div>
    </>
  )

  const kebab = (
    <Menu
      align="end"
      trigger={<button className="kebab" aria-label={t('contentHub.list.moreActions')}>{I.kebab()}</button>}
      items={actions.menuItems}
    />
  )

  if (list) {
    return (
      <div className="hrow">
        <div className={`ricon ${hub.layout === 'collection' ? 'coll' : hub.layout === 'booth' ? 'booth' : ''}`}>
          {hub.layout === 'collection' ? I.grid(22) : hub.layout === 'booth' ? I.booth(22) : I.stack(22)}
        </div>
        <div className="rmain">
          <div className="rtitle">
            <span className="cname">{hub.name}</span>
            <StatusBadge hub={hub} sharedBadge={sharedBadge} />
            <TypeChip hub={hub} />
            {onBooth && <BoothBadge />}
          </div>
          {counts}
        </div>
        <div className="rowner">{owner}</div>
        <div className="ractions">
          {!readOnly && <PublishSwitch hub={hub} onToggle={actions.onTogglePublish} />}
          <button className="send" onClick={actions.onShare} title={t('contentHub.list.share')}>{I.share()}</button>
          <button className="send" onClick={actions.onPreview} title={t('contentHub.list.preview')}>{I.eye()}</button>
          {!readOnly && (
            <button
              className="send"
              disabled={!actions.onAnalytics}
              onClick={actions.onAnalytics}
              title={t(actions.onAnalytics ? 'contentHub.list.analytics' : 'contentHub.list.analyticsLocked')}
            >
              {I.views(16)}
            </button>
          )}
          {!readOnly && <button className="btn btns" onClick={actions.onEdit}>{t('contentHub.list.editHub')}</button>}
          {kebab}
        </div>
      </div>
    )
  }

  return (
    <div className="hcard">
      <div className="thumb">
        <TypeChip hub={hub} />
        {onBooth && <BoothBadge />}
        <StatusBadge hub={hub} sharedBadge={sharedBadge} />
        <HubCoverPreview hub={hub} />
      </div>
      <div className="cbody">
        <div className="cname">{hub.name}</div>
        {counts}
        <div className="f1" />
        <div className="cfoot">{owner}</div>
        <div className="cactions">
          <button className="qa" onClick={actions.onShare} title={t('contentHub.list.share')}>{I.share(15)}</button>
          <button className="qa" onClick={actions.onPreview} title={t('contentHub.list.preview')}>{I.eye(15)}</button>
          {!readOnly && (
            <button
              className="qa"
              disabled={!actions.onAnalytics}
              onClick={actions.onAnalytics}
              title={t(actions.onAnalytics ? 'contentHub.list.analytics' : 'contentHub.list.analyticsLocked')}
            >
              {I.views(15)}
            </button>
          )}
          <div className="f1" />
          {!readOnly && <PublishSwitch hub={hub} onToggle={actions.onTogglePublish} />}
          {!readOnly && <button className="btn btns" onClick={actions.onEdit}>{t('contentHub.list.edit')}</button>}
          {kebab}
        </div>
      </div>
    </div>
  )
}
