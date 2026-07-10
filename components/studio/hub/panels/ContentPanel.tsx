'use client'

import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { HubContent, HubItem, HubLayout, HubTopic } from '@/lib/studio/hub-types'
import { flattenItems } from '@/lib/studio/hub-types'
import { kindLabel } from '../CollectionPage'
import { HubIcons as I } from '../hub-icons'

function generateId() {
  return Math.random().toString(36).slice(2, 10)
}

/**
 * The Content segment of the editor sidebar. Collection hubs get the mock's
 * flat, drag-reorderable item list; stack hubs get a topic accordion (one
 * expanded at a time) — rename / reorder / delete topics, reorder items within
 * a topic, add content per topic — since topics drive the buyer-facing rail.
 * Expanding a topic also focuses it in the live preview via onFocusTopic.
 */
export default function ContentPanel({
  layout,
  content,
  onContent,
  onAddContent,
  onFocusTopic,
}: {
  layout: HubLayout
  content: HubContent
  onContent: (next: HubContent) => void
  onAddContent: (topicId: string | null) => void
  onFocusTopic?: (topicId: string) => void
}) {
  const { t } = useTranslation()
  const [dragItem, setDragItem] = useState<{ topicId: string; itemId: string } | null>(null)
  const [dragOverItem, setDragOverItem] = useState<string | null>(null)
  const [dragTopic, setDragTopic] = useState<string | null>(null)
  const [dragOverTopic, setDragOverTopic] = useState<string | null>(null)

  const topics = content.topics ?? []
  const items = flattenItems(content)

  // Accordion: one topic open at a time; falls back to the first when the open
  // one is removed (or was never set).
  const [openIdState, setOpenId] = useState<string | null>(topics[0]?.id ?? null)
  const openId = openIdState && topics.some((tp) => tp.id === openIdState) ? openIdState : topics[0]?.id ?? null

  const removeItem = (itemId: string) => {
    onContent({
      topics: topics
        .map((tp) => ({ ...tp, videos: tp.videos.filter((v) => v.id !== itemId) }))
        .filter((tp) => layout === 'stack' || tp.videos.length > 0),
    })
  }

  const reorderItem = (topicId: string, fromId: string, toId: string) => {
    if (fromId === toId) return
    onContent({
      topics: topics.map((tp) => {
        if (tp.id !== topicId) return tp
        const vids = [...tp.videos]
        const from = vids.findIndex((v) => v.id === fromId)
        const to = vids.findIndex((v) => v.id === toId)
        if (from < 0 || to < 0) return tp
        const [moved] = vids.splice(from, 1)
        vids.splice(to, 0, moved)
        return { ...tp, videos: vids }
      }),
    })
  }

  const reorderTopic = (fromId: string, toId: string) => {
    if (fromId === toId) return
    const next = [...topics]
    const from = next.findIndex((tp) => tp.id === fromId)
    const to = next.findIndex((tp) => tp.id === toId)
    if (from < 0 || to < 0) return
    const [moved] = next.splice(from, 1)
    next.splice(to, 0, moved)
    onContent({ topics: next })
  }

  const renameTopic = (topicId: string, name: string) => {
    onContent({ topics: topics.map((tp) => (tp.id === topicId ? { ...tp, name } : tp)) })
  }

  const removeTopic = (topicId: string) => {
    onContent({ topics: topics.filter((tp) => tp.id !== topicId) })
  }

  const addTopic = () => {
    const id = generateId()
    onContent({ topics: [...topics, { id, name: t('contentHub.editor.newTopicName'), videos: [] }] })
    setOpenId(id)
    onFocusTopic?.(id)
  }

  const itemRow = (item: HubItem, topic: HubTopic) => (
    <div
      key={item.id}
      className={`crow ${dragItem?.itemId === item.id ? 'dragging' : ''} ${dragOverItem === item.id ? 'drag-over' : ''}`}
      draggable
      onDragStart={() => setDragItem({ topicId: topic.id, itemId: item.id })}
      onDragOver={(e) => {
        if (dragItem && dragItem.topicId === topic.id) {
          e.preventDefault()
          setDragOverItem(item.id)
        }
      }}
      onDragLeave={() => setDragOverItem((cur) => (cur === item.id ? null : cur))}
      onDrop={(e) => {
        e.preventDefault()
        if (dragItem && dragItem.topicId === topic.id) reorderItem(topic.id, dragItem.itemId, item.id)
        setDragItem(null)
        setDragOverItem(null)
      }}
      onDragEnd={() => {
        setDragItem(null)
        setDragOverItem(null)
      }}
    >
      <span className="hnd" title={t('content.dragToReorder')}>{I.drag()}</span>
      <span className="cn">{item.title}</span>
      <span className="kchip">{kindLabel(item, t)}</span>
      <button className="crm" title={t('contentHub.editor.removeFromHub')} onClick={() => removeItem(item.id)}>
        {I.close(12)}
      </button>
    </div>
  )

  if (layout === 'collection') {
    const topic = topics.find((tp) => tp.videos.length > 0) ?? topics[0]
    return (
      <>
        <span className="edsec">{t('contentHub.editor.contentCount', { count: items.length })}</span>
        {topic && topic.videos.map((item) => itemRow(item, topic))}
        <button className="addc" onClick={() => onAddContent(null)}>
          {I.plus(14)}
          {t('contentHub.editor.addContent')}
        </button>
        <p className="edhint">{t('contentHub.editor.contentHint')}</p>
      </>
    )
  }

  const stackItemRow = (item: HubItem, topic: HubTopic) => {
    const isVideo = item.content_type === 'video'
    return (
      <div
        key={item.id}
        className={`titem ${dragItem?.itemId === item.id ? 'dragging' : ''} ${dragOverItem === item.id ? 'drag-over' : ''}`}
        draggable
        onDragStart={() => setDragItem({ topicId: topic.id, itemId: item.id })}
        onDragOver={(e) => {
          if (dragItem && dragItem.topicId === topic.id) {
            e.preventDefault()
            setDragOverItem(item.id)
          }
        }}
        onDragLeave={() => setDragOverItem((cur) => (cur === item.id ? null : cur))}
        onDrop={(e) => {
          e.preventDefault()
          if (dragItem && dragItem.topicId === topic.id) reorderItem(topic.id, dragItem.itemId, item.id)
          setDragItem(null)
          setDragOverItem(null)
        }}
        onDragEnd={() => {
          setDragItem(null)
          setDragOverItem(null)
        }}
      >
        <span className="hnd" title={t('content.dragToReorder')}>{I.drag()}</span>
        <span className="cn">{item.title}</span>
        <span className={`tv ${isVideo ? 'video' : item.content_type === 'embed' ? 'link' : 'story'}`}>
          {isVideo ? I.video() : I.link(12)}
          {kindLabel(item, t)}
        </span>
        <button className="crm" title={t('contentHub.editor.removeFromHub')} onClick={() => removeItem(item.id)}>
          {I.close(12)}
        </button>
      </div>
    )
  }

  return (
    <>
      <span className="edsec">{t('contentHub.editor.contentCount', { count: items.length })}</span>
      <button className="addc" onClick={addTopic}>
        {I.plus(14)}
        {t('contentHub.editor.addTopic')}
      </button>
      {topics.map((topic) => {
        const open = topic.id === openId
        return (
          <div
            key={topic.id}
            className={`tcard ${open ? 'on' : ''} ${dragTopic === topic.id ? 'dragging' : ''} ${dragOverTopic === topic.id ? 'drag-over' : ''}`}
            onDragOver={(e) => {
              if (dragTopic) {
                e.preventDefault()
                setDragOverTopic(topic.id)
              }
            }}
            onDrop={(e) => {
              e.preventDefault()
              if (dragTopic) reorderTopic(dragTopic, topic.id)
              setDragTopic(null)
              setDragOverTopic(null)
            }}
          >
            <div
              className="thd"
              onClick={() => {
                setOpenId(open ? null : topic.id)
                if (!open) onFocusTopic?.(topic.id)
              }}
            >
              <span
                className="hnd"
                draggable
                onDragStart={() => setDragTopic(topic.id)}
                onDragEnd={() => {
                  setDragTopic(null)
                  setDragOverTopic(null)
                }}
                title={t('content.dragToReorder')}
              >
                {I.drag()}
              </span>
              <input
                className="tnm"
                value={topic.name}
                onChange={(e) => renameTopic(topic.id, e.target.value)}
                onClick={(e) => e.stopPropagation()}
                aria-label={t('contentHub.editor.topicName')}
              />
              <span className="cpill">{topic.videos.length}</span>
              <span className={`chev ${open ? 'dn' : ''}`}>{I.chevronDown(14)}</span>
              <button
                className="crm"
                title={t('contentHub.editor.removeTopic')}
                onClick={(e) => {
                  e.stopPropagation()
                  removeTopic(topic.id)
                }}
              >
                {I.close(12)}
              </button>
            </div>
            {open && (
              <div className="titems">
                {topic.videos.map((item) => stackItemRow(item, topic))}
                <button className="addc" style={{ padding: 9, fontSize: 12.5, marginTop: 0 }} onClick={() => onAddContent(topic.id)}>
                  {I.plus(12)}
                  {t('contentHub.editor.addContent')}
                </button>
              </div>
            )}
          </div>
        )
      })}
      <p className="edhint">{t('contentHub.editor.contentHint')}</p>
    </>
  )
}
