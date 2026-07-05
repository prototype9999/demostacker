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
 * flat, drag-reorderable item list; stack hubs get the full topic tree
 * (rename / reorder / delete topics, reorder items within a topic, add
 * content per topic) since topics drive the buyer-facing rail.
 */
export default function ContentPanel({
  layout,
  content,
  onContent,
  onAddContent,
}: {
  layout: HubLayout
  content: HubContent
  onContent: (next: HubContent) => void
  onAddContent: (topicId: string | null) => void
}) {
  const { t } = useTranslation()
  const [dragItem, setDragItem] = useState<{ topicId: string; itemId: string } | null>(null)
  const [dragOverItem, setDragOverItem] = useState<string | null>(null)
  const [dragTopic, setDragTopic] = useState<string | null>(null)
  const [dragOverTopic, setDragOverTopic] = useState<string | null>(null)

  const topics = content.topics ?? []
  const items = flattenItems(content)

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
    onContent({ topics: [...topics, { id: generateId(), name: t('contentHub.editor.newTopicName'), videos: [] }] })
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

  return (
    <>
      <span className="edsec">{t('contentHub.editor.contentCount', { count: items.length })}</span>
      {topics.map((topic) => (
        <div
          key={topic.id}
          className={dragTopic === topic.id ? 'dragging' : ''}
          style={{
            display: 'flex', flexDirection: 'column', gap: 6, padding: '8px 0 4px',
            borderTop: '1px solid var(--border)',
            outline: dragOverTopic === topic.id ? '2px solid var(--primary-border)' : 'none',
            borderRadius: 8,
          }}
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
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span
              className="hnd"
              style={{ color: 'var(--text-dim)', cursor: 'grab', display: 'inline-flex' }}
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
              value={topic.name}
              onChange={(e) => renameTopic(topic.id, e.target.value)}
              aria-label={t('contentHub.editor.topicName')}
              style={{
                flex: 1, minWidth: 0, border: '1px solid transparent', background: 'none', borderRadius: 7,
                padding: '4px 6px', fontSize: 12.5, fontWeight: 800, color: 'var(--text)', fontFamily: 'var(--font-sans)', outline: 'none',
              }}
              onFocus={(e) => { e.target.style.borderColor = 'var(--primary-border)' }}
              onBlur={(e) => { e.target.style.borderColor = 'transparent' }}
            />
            <span className="kchip">{topic.videos.length}</span>
            <button className="crm" title={t('contentHub.editor.removeTopic')} onClick={() => removeTopic(topic.id)}>
              {I.close(12)}
            </button>
          </div>
          {topic.videos.map((item) => itemRow(item, topic))}
          <button
            className="addc"
            style={{ padding: 8, fontSize: 12 }}
            onClick={() => onAddContent(topic.id)}
          >
            {I.plus(12)}
            {t('contentHub.editor.addContent')}
          </button>
        </div>
      ))}
      <button className="addc" onClick={addTopic}>
        {I.plus(14)}
        {t('contentHub.editor.addTopic')}
      </button>
      <p className="edhint">{t('contentHub.editor.contentHint')}</p>
    </>
  )
}
