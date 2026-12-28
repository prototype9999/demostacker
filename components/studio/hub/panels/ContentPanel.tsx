'use client'

import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { HubContent, HubItem, HubQaEntry, HubTopic } from '@/lib/studio/hub-types'
import { flattenItems } from '@/lib/studio/hub-types'
import { kindLabel } from '../hub-theme'
import { HubIcons as I } from '../hub-icons'
import Menu from '@/components/ui/Menu'

function generateId() {
  return Math.random().toString(36).slice(2, 10)
}

/**
 * The Content segment of the editor sidebar: a topic accordion (one expanded
 * at a time) — rename / reorder / delete topics, reorder items within a topic,
 * add content per topic. Topics drive the stack rail and the collection page's
 * topic tab row. Expanding a topic also focuses it in the live preview via
 * onFocusTopic.
 */
export default function ContentPanel({
  content,
  onContent,
  onAddContent,
  onRenameItem,
  onCommitItemTitle,
  onFocusTopic,
  qaEnabled = false,
  onAddQuestion,
  onAttachQa,
}: {
  content: HubContent
  onContent: (next: HubContent) => void
  onAddContent: (topicId: string | null) => void
  /** Live keystrokes on an item's title (draft-only, like renameTopic). */
  onRenameItem: (itemId: string, title: string) => void
  /** Blur/Enter on an item's title — write a library-backed rename through. */
  onCommitItemTitle: (itemId: string) => void
  onFocusTopic?: (topicId: string) => void
  /** Collection hubs only — show the per-topic Q&A question list ('qa' template). */
  qaEnabled?: boolean
  onAddQuestion?: (topicId: string) => void
  onAttachQa?: (entryId: string) => void
}) {
  const { t } = useTranslation()
  const [dragItem, setDragItem] = useState<{ topicId: string; itemId: string } | null>(null)
  const [dragOverItem, setDragOverItem] = useState<string | null>(null)
  const [dragTopic, setDragTopic] = useState<string | null>(null)
  const [dragOverTopic, setDragOverTopic] = useState<string | null>(null)
  const [dragQa, setDragQa] = useState<{ topicId: string; entryId: string } | null>(null)
  const [dragOverQa, setDragOverQa] = useState<string | null>(null)

  const topics = content.topics ?? []
  const items = flattenItems(content)

  // Accordion: one topic open at a time; falls back to the first when the open
  // one is removed (or was never set).
  const [openIdState, setOpenId] = useState<string | null>(topics[0]?.id ?? null)
  const openId = openIdState && topics.some((tp) => tp.id === openIdState) ? openIdState : topics[0]?.id ?? null

  const removeItem = (itemId: string) => {
    onContent({ ...content, topics: topics.map((tp) => ({ ...tp, videos: tp.videos.filter((v) => v.id !== itemId) })) })
  }

  const moveItem = (fromTopicId: string, itemId: string, toTopicId: string, beforeId?: string) => {
    if (fromTopicId === toTopicId && (!beforeId || beforeId === itemId)) return
    let moving: HubItem | undefined
    const stripped = topics.map((tp) => {
      if (tp.id !== fromTopicId) return tp
      moving = tp.videos.find((v) => v.id === itemId)
      return { ...tp, videos: tp.videos.filter((v) => v.id !== itemId) }
    })
    if (!moving) return
    onContent({
      ...content,
      topics: stripped.map((tp) => {
        if (tp.id !== toTopicId) return tp
        const vids = [...tp.videos]
        const at = beforeId ? vids.findIndex((v) => v.id === beforeId) : -1
        if (at >= 0) vids.splice(at, 0, moving!)
        else vids.push(moving!)
        return { ...tp, videos: vids }
      }),
    })
  }

  const reorderItem = (topicId: string, fromId: string, toId: string) => {
    if (fromId === toId) return
    onContent({
      ...content,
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
    onContent({ ...content, topics: next })
  }

  const renameTopic = (topicId: string, name: string) => {
    onContent({ ...content, topics: topics.map((tp) => (tp.id === topicId ? { ...tp, name } : tp)) })
  }

  const removeTopic = (topicId: string) => {
    onContent({ ...content, topics: topics.filter((tp) => tp.id !== topicId) })
  }

  const addTopic = () => {
    const id = generateId()
    onContent({ ...content, topics: [...topics, { id, name: t('contentHub.editor.newTopicName'), videos: [] }] })
    setOpenId(id)
    onFocusTopic?.(id)
  }

  const removeQa = (entryId: string) => {
    onContent({ ...content, topics: topics.map((tp) => ({ ...tp, qa: (tp.qa ?? []).filter((e) => e.id !== entryId) })) })
  }

  const detachQa = (entryId: string) => {
    onContent({
      ...content,
      topics: topics.map((tp) => ({
        ...tp,
        qa: (tp.qa ?? []).map((e) => (e.id === entryId ? { ...e, item: undefined } : e)),
      })),
    })
  }

  const reorderQa = (topicId: string, fromId: string, toId: string) => {
    if (fromId === toId) return
    onContent({
      ...content,
      topics: topics.map((tp) => {
        if (tp.id !== topicId) return tp
        const qa = [...(tp.qa ?? [])]
        const from = qa.findIndex((e) => e.id === fromId)
        const to = qa.findIndex((e) => e.id === toId)
        if (from < 0 || to < 0) return tp
        const [moved] = qa.splice(from, 1)
        qa.splice(to, 0, moved)
        return { ...tp, qa }
      }),
    })
  }

  const qaRow = (entry: HubQaEntry, topic: HubTopic) => {
    const isVideo = entry.item?.content_type === 'video'
    return (
      <div
        key={entry.id}
        className={`titem ${dragQa?.entryId === entry.id ? 'dragging' : ''} ${dragOverQa === entry.id ? 'drag-over' : ''}`}
        draggable
        onDragStart={() => setDragQa({ topicId: topic.id, entryId: entry.id })}
        onDragOver={(e) => {
          if (dragQa && dragQa.topicId === topic.id) {
            e.preventDefault()
            setDragOverQa(entry.id)
          }
        }}
        onDragLeave={() => setDragOverQa((cur) => (cur === entry.id ? null : cur))}
        onDrop={(e) => {
          e.preventDefault()
          if (dragQa && dragQa.topicId === topic.id) reorderQa(topic.id, dragQa.entryId, entry.id)
          setDragQa(null)
          setDragOverQa(null)
        }}
        onDragEnd={() => {
          setDragQa(null)
          setDragOverQa(null)
        }}
      >
        <span className="hnd" title={t('content.dragToReorder')}>{I.drag()}</span>
        <span className="cn">{entry.q}</span>
        {entry.item && (
          <span className={`tv ${isVideo ? 'video' : entry.item.content_type === 'embed' ? 'link' : 'story'}`}>
            {isVideo ? I.video() : I.link(12)}
            {kindLabel(entry.item, t)}
          </span>
        )}
        <button
          className="crm"
          title={t(entry.item ? 'contentHub.editor.detachAnswerAsset' : 'contentHub.editor.attachAnswerAsset')}
          onClick={() => (entry.item ? detachQa(entry.id) : onAttachQa?.(entry.id))}
        >
          {I.library(12)}
        </button>
        <button className="crm" title={t('contentHub.editor.removeQuestion')} onClick={() => removeQa(entry.id)}>
          {I.close(12)}
        </button>
      </div>
    )
  }

  const stackItemRow = (item: HubItem, topic: HubTopic) => {
    const isVideo = item.content_type === 'video'
    // Drag lives on the handle (not the row) so selecting text in the title
    // input can't start a reorder — same split as the topic header above.
    return (
      <div
        key={item.id}
        className={`titem ${dragItem?.itemId === item.id ? 'dragging' : ''} ${dragOverItem === item.id ? 'drag-over' : ''}`}
        onDragOver={(e) => {
          if (dragItem) {
            e.preventDefault()
            setDragOverItem(item.id)
          }
        }}
        onDragLeave={() => setDragOverItem((cur) => (cur === item.id ? null : cur))}
        onDrop={(e) => {
          e.preventDefault()
          if (dragItem) {
            if (dragItem.topicId === topic.id) reorderItem(topic.id, dragItem.itemId, item.id)
            else moveItem(dragItem.topicId, dragItem.itemId, topic.id, item.id)
          }
          setDragItem(null)
          setDragOverItem(null)
        }}
      >
        <span
          className="hnd"
          draggable
          onDragStart={() => setDragItem({ topicId: topic.id, itemId: item.id })}
          onDragEnd={() => {
            setDragItem(null)
            setDragOverItem(null)
          }}
          title={t('content.dragToReorder')}
        >
          {I.drag()}
        </span>
        <input
          className="inm"
          value={item.title}
          onChange={(e) => onRenameItem(item.id, e.target.value)}
          onBlur={() => onCommitItemTitle(item.id)}
          onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur() }}
          aria-label={t('contentHub.editor.itemName')}
          title={t('contentHub.editor.itemRenameHint')}
        />
        <span className={`tv ${isVideo ? 'video' : item.content_type === 'embed' ? 'link' : 'story'}`}>
          {isVideo ? I.video() : I.link(12)}
          {kindLabel(item, t)}
        </span>
        {topics.length > 1 && (
          <Menu
            align="end"
            trigger={
              <button type="button" className="crm" title={t('contentHub.editor.moveToTopic')} aria-label={t('contentHub.editor.moveToTopic')}>
                {I.chevronDown(12)}
              </button>
            }
            items={[
              { heading: t('contentHub.editor.moveToTopic') },
              ...topics.filter((tp) => tp.id !== topic.id).map((tp) => ({
                label: tp.name,
                onSelect: () => moveItem(topic.id, item.id, tp.id),
              })),
            ]}
          />
        )}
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
              if (dragTopic || (dragItem && dragItem.topicId !== topic.id)) {
                e.preventDefault()
                setDragOverTopic(topic.id)
              }
            }}
            onDrop={(e) => {
              e.preventDefault()
              if (dragTopic) reorderTopic(dragTopic, topic.id)
              else if (dragItem && dragItem.topicId !== topic.id) moveItem(dragItem.topicId, dragItem.itemId, topic.id)
              setDragTopic(null)
              setDragOverTopic(null)
              setDragItem(null)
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
                {qaEnabled && (
                  <>
                    <span className="edsec" style={{ marginTop: 10 }}>{t('contentHub.editor.questionsLabel')}</span>
                    {(topic.qa ?? []).map((entry) => qaRow(entry, topic))}
                    <button className="addc" style={{ padding: 9, fontSize: 12.5, marginTop: 0 }} onClick={() => onAddQuestion?.(topic.id)}>
                      {I.plus(12)}
                      {t('contentHub.editor.addQuestion')}
                    </button>
                  </>
                )}
              </div>
            )}
          </div>
        )
      })}
      <p className="edhint">{t('contentHub.editor.contentHint')}</p>
    </>
  )
}
