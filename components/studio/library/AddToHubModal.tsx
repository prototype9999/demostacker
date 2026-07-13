'use client'

import { useEffect, useState } from 'react'
import type { TFunction } from 'i18next'
import type { SupabaseClient, User } from '@supabase/supabase-js'
import Modal from '@/components/ui/Modal'
import type { Hub, HubItem } from '@/lib/studio/hub-types'
import { hubItemCount, flattenItems } from '@/lib/studio/hub-types'
import { listOwnHubs, updateHub } from '@/lib/studio/hub-service'
import { shareUrl } from '@/lib/studio/demo-service'
import type { OrgLibraryItem } from '@/lib/studio/org-library-service'
import { snapshotCoverUrl } from './OrgAssetCard'

// "+ Add to hub" from an org-library card: pick one of your hubs and the item
// is appended to its last topic (mirroring the hub editor's addItem fallback),
// stamped with library_asset_id / demo_id so reuse stats can count it.

function generateId() {
  return Math.random().toString(36).slice(2, 10)
}

export function orgItemToHubItem(item: OrgLibraryItem): Omit<HubItem, 'id'> {
  const snap = item.snapshot
  if (snap.type === 'demo') {
    return {
      title: snap.name,
      url: shareUrl(snap.share_token ?? ''),
      content_type: 'embed',
      source: 'demo',
      demo_id: item.demo_id ?? undefined,
      thumbnail_url: snap.thumb_url ?? undefined,
    }
  }
  return {
    title: snap.name,
    url: snap.url ?? '',
    content_type: snap.type,
    source: 'library',
    library_asset_id: item.asset_id ?? undefined,
    thumbnail_url: snapshotCoverUrl(snap) ?? undefined,
  }
}

export default function AddToHubModal({
  client,
  user,
  item,
  t,
  onClose,
  onAdded,
  onError,
}: {
  client: SupabaseClient | null
  user: User | null
  item: OrgLibraryItem
  t: TFunction
  onClose: () => void
  onAdded: (hub: Hub) => void
  onError: (err: unknown) => void
}) {
  const [hubs, setHubs] = useState<Hub[] | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)

  useEffect(() => {
    listOwnHubs(client, user)
      .then((list) => setHubs(list.filter((h) => !h.archived_at)))
      .catch(() => setHubs([]))
  }, [client, user])

  const alreadyIn = (hub: Hub): boolean => {
    const probe = orgItemToHubItem(item)
    return flattenItems(hub.content).some(
      (it) =>
        (probe.demo_id && it.demo_id === probe.demo_id) ||
        (probe.library_asset_id && it.library_asset_id === probe.library_asset_id) ||
        (probe.url && it.url === probe.url),
    )
  }

  const add = async (hub: Hub) => {
    setBusyId(hub.id)
    try {
      const topics = [...(hub.content?.topics ?? [])]
      if (topics.length === 0) {
        topics.push({ id: generateId(), name: t('contentHub.editor.newTopicName'), videos: [] })
      }
      const idx = hub.layout === 'collection' ? 0 : topics.length - 1
      const withId: HubItem = { ...orgItemToHubItem(item), id: generateId() }
      topics[idx] = { ...topics[idx], videos: [...topics[idx].videos, withId] }
      await updateHub(client, user, hub.id, { content: { topics } })
      onAdded(hub)
    } catch (err) {
      onError(err)
    } finally {
      setBusyId(null)
    }
  }

  return (
    <Modal open onClose={onClose} title={t('orgLibrary.card.addToHubTitle')} subtitle={item.snapshot.name}>
      <div className="flex flex-col gap-1.5 px-[22px] py-4">
        {hubs === null ? (
          <p className="text-[13px] py-4 text-center m-0" style={{ color: 'var(--text-muted)' }}>{t('common.loading')}</p>
        ) : hubs.length === 0 ? (
          <p className="text-[13px] py-4 text-center m-0" style={{ color: 'var(--text-muted)' }}>{t('orgLibrary.card.noHubs')}</p>
        ) : (
          hubs.map((h) => {
            const inHub = alreadyIn(h)
            return (
              <button
                key={h.id}
                onClick={() => !inHub && add(h)}
                disabled={inHub || busyId !== null}
                className="flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-left disabled:opacity-60"
                style={{ background: 'var(--surface)', border: '1px solid var(--border)' }}
              >
                <span className="flex-1 min-w-0">
                  <span className="block text-[13.5px] font-bold truncate">{h.name}</span>
                  <span className="block text-[11.5px]" style={{ color: 'var(--text-dim)' }}>
                    {t('orgLibrary.card.hubMeta', { count: hubItemCount(h) })}
                  </span>
                </span>
                <span className="text-[12px] font-bold flex-shrink-0" style={{ color: inHub ? 'var(--text-dim)' : 'var(--primary-ink)' }}>
                  {busyId === h.id ? '…' : inHub ? t('orgLibrary.card.alreadyInHub') : t('orgLibrary.card.addAction')}
                </span>
              </button>
            )
          })
        )}
      </div>
    </Modal>
  )
}
