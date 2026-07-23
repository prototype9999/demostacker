'use client'

import { Fragment, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { HubItem, HubQaEntry, HubSnapshot, HubStat, HubTopic } from '@/lib/studio/hub-types'
import { flattenItems, visibleQaTopics, visibleTopics } from '@/lib/studio/hub-types'
import { itemThumbUrl } from '@/lib/studio/item-thumb'
import { accentStyle, brandInitial, defaultStats, kindLabel, MAX_BAND_ITEMS, MAX_QA_ASSETS, resolveSlot, templateDef } from './hub-theme'
import { typefaceStyle, useHubTypeface } from './hub-fonts'
import { HubIcons as I } from './hub-icons'
import ItemCover from './ItemCover'
import InlineText, { type InlineEditingApi } from './editor/InlineText'
import RichInlineText from './editor/RichInlineText'

export interface CollectionEditing extends InlineEditingApi {
  stats: HubStat[]
  commitStatText: (i: number, field: 'value' | 'label', text: string) => void
  addStat: (kind?: 'stat' | 'button') => void
  removeStat: (i: number) => void
  moveStat: (from: number, to: number) => void
  commitItemText: (itemId: string, field: 'title' | 'description', text: string) => void
  removeItem: (itemId: string) => void
  openPicker: (topicId?: string | null) => void
  addQaEntry: (topicId: string) => void
  removeQaEntry: (entryId: string) => void
  moveQaEntry: (topicId: string, entryId: string, dir: 1 | -1) => void
  commitQaText: (entryId: string, field: 'q' | 'a', text: string) => void
  setQaSplit: (entryId: string, ratio: number) => void
  attachQaAsset: (entryId: string) => void
  detachQaAsset: (entryId: string) => void
  /** Resource tiles in the row under the Q&A accordion (content.qaAssets). */
  addQaSectionAsset: () => void
  removeQaSectionAsset: (itemId: string) => void
  moveQaSectionAsset: (from: number, to: number) => void
}

/**
 * The customer-branded collection landing page. One renderer for all three
 * surfaces: the editor canvas (editing set — inline text slots and card
 * tools), the in-studio preview, and the public /s share view (onOpenItem).
 * Deliberately a light, customer-branded document regardless of app theme.
 */
export default function CollectionPage({
  snapshot,
  editing = null,
  onOpenItem,
  onCtaClick,
  onOpenQuestionForm,
  focusTopic,
}: {
  snapshot: HubSnapshot
  editing?: CollectionEditing | null
  onOpenItem?: (item: HubItem) => void
  /** Share-view analytics: a CTA slot was clicked (href set when it opens a link). */
  onCtaClick?: (slot: string, href?: string) => void
  /** A button with action 'question-form' was clicked — open the popup. */
  onOpenQuestionForm?: () => void
  /** Editor-controlled focus: the sidebar accordion switches the active topic tab. */
  focusTopic?: { id: string; nonce: number } | null
}) {
  const { t } = useTranslation()
  const tpl = templateDef(snapshot.template)
  const brand = snapshot.brand ?? {}
  const page = snapshot.page ?? {}
  const items = flattenItems(snapshot.content)
  const brandName = brand.brand_name || snapshot.name
  const stats: HubStat[] = editing?.stats ?? page.stats ?? defaultStats(t)
  const gridRef = useRef<HTMLDivElement | null>(null)
  useHubTypeface(brand.typeface)

  // Topic tabs — shared by the grid templates and the Q&A template (they are
  // mutually exclusive, so one activeId serves both). Creators see every topic
  // (so empty ones can be filled from the canvas); viewers only nonempty ones —
  // "nonempty" meaning videos for the grid, questions for Q&A. With fewer than
  // two tabs the page renders as a single untabbed stream.
  const allTopics = snapshot.content?.topics ?? []
  const qaTopics = editing ? allTopics : visibleQaTopics(snapshot.content)
  const tabTopics = tpl.showQa ? qaTopics : editing ? allTopics : visibleTopics(snapshot.content)
  const showTabs = (tpl.showGrid || tpl.showQa) && tabTopics.length >= 2
  const showAllTab = brand.show_all_tab !== false
  // null = the "All" tab when enabled; stale/removed ids fall back gracefully.
  const [activeId, setActiveId] = useState<string | null>(null)
  // Editor only: the band's "+" menu (metric vs button) and drag-reorder state.
  const [addOpen, setAddOpen] = useState(false)
  const [statDrag, setStatDrag] = useState<number | null>(null)
  const [statOver, setStatOver] = useState<number | null>(null)
  const activeTopic =
    showAllTab && activeId === null
      ? null
      : tabTopics.find((tp) => tp.id === activeId) ?? (showAllTab ? null : tabTopics[0] ?? null)
  const gridItems = showTabs && activeTopic ? activeTopic.videos ?? [] : items
  // Q&A: a selected pill filters to one topic (its heading would be redundant);
  // the "All" pill keeps the grouped view with section headings.
  const qaFiltered = showTabs && activeTopic !== null
  const qaSections = qaFiltered && activeTopic ? [activeTopic] : qaTopics

  // Q&A accordion state: the inverted set makes the editor default-expanded
  // (so new entries open) and the viewer default-collapsed, with one piece of
  // state. Entry-id keyed, so it survives tab switches.
  const [qaToggled, setQaToggled] = useState<Set<string>>(new Set())
  const qaOpen = (id: string) => (editing ? !qaToggled.has(id) : qaToggled.has(id))
  const qaToggle = (id: string) =>
    setQaToggled((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })

  // Expanding a topic in the editor sidebar switches the canvas tab (nonce
  // dedupes so re-renders don't re-fire; mirrors StackPlayerPage). With fewer
  // than two topics showTabs is false and this degrades to a plain scroll.
  const focusHandled = useRef(0)
  useEffect(() => {
    if (!focusTopic || focusTopic.nonce === focusHandled.current) return
    focusHandled.current = focusTopic.nonce
    if (!allTopics.some((tp) => tp.id === focusTopic.id)) return
    setActiveId(focusTopic.id)
    gridRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }, [focusTopic, allTopics])

  const showStats = tpl.showStats && brand.show_stats !== false
  // Partner logo row: uploaded partner logos, else the single brand mark alone.
  const partnerLogos = brand.logos?.length
    ? brand.logos
    : brand.logo_url
      ? [{ url: brand.logo_url, name: brand.logo_name ?? undefined }]
      : []
  const showPoweredBy = brand.show_powered_by !== false
  const showFooter = brand.show_footer !== false
  // Hero: first item with a real (stored or derivable) cover; on the read-only
  // share/preview surfaces fall back to the first item's branded cover so the
  // hero is never an empty box. The editor keeps the instructional placeholder.
  const heroReal = items.find((it) => itemThumbUrl(it)) ?? null
  const heroItem = heroReal ?? (!editing && items.length > 0 ? items[0] : null)
  const heroPlayable =
    !!heroItem && (heroItem.content_type === 'video' || heroItem.content_type === 'embed' || heroItem.source === 'demo')

  const slotText = (slot: string, fallback: string) => resolveSlot(page, slot, fallback)
  const isHidden = (slot: string) => page.overrides?.[slot]?.hidden === true

  const openHref = (slot: string) => {
    const o = page.overrides?.[slot]
    onCtaClick?.(slot, o?.href ?? undefined)
    if (o?.action === 'question-form') onOpenQuestionForm?.()
    else if (o?.href) window.open(o.href, '_blank', 'noopener')
  }

  const startTour = () => {
    const o = page.overrides?.['hero.ctaPrimary']
    onCtaClick?.('hero.ctaPrimary', o?.href ?? undefined)
    if (o?.action === 'question-form') onOpenQuestionForm?.()
    else if (o?.href) window.open(o.href, '_blank', 'noopener')
    else gridRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  const text = (
    slot: string,
    fallback: string,
    opts: { as?: string; className?: string; block?: boolean; singleLine?: boolean; defaultAlign?: 'left' | 'center' | 'right' } = {},
  ) => {
    if (isHidden(slot)) return null
    return (
      <InlineText
        slot={slot}
        fallback={fallback}
        page={page}
        editing={editing}
        as={opts.as ?? 'span'}
        className={opts.className}
        block={opts.block}
        singleLine={opts.singleLine}
        defaultAlign={opts.defaultAlign}
      />
    )
  }

  const statCell = (stat: HubStat, i: number) => {
    const isButton = stat.kind === 'button'
    const dragClasses = `${statDrag === i ? ' dragging' : ''}${statOver === i && statDrag !== null && statDrag !== i ? ' drag-over' : ''}`
    return (
      <div
        className={`${isButton ? 'gstat gbtn' : 'gstat'}${dragClasses}`}
        key={i}
        onDragOver={editing ? (e) => { if (statDrag !== null && statDrag !== i) { e.preventDefault(); setStatOver(i) } } : undefined}
        onDragLeave={editing ? () => setStatOver((cur) => (cur === i ? null : cur)) : undefined}
        onDrop={editing ? (e) => { e.preventDefault(); if (statDrag !== null && statDrag !== i) editing.moveStat(statDrag, i); setStatDrag(null); setStatOver(null) } : undefined}
      >
        {editing && (
          <div className="stattools">
            <span
              className="hnd"
              draggable
              title={t('content.dragToReorder')}
              onDragStart={(e) => { setStatDrag(i); e.dataTransfer.effectAllowed = 'move' }}
              onDragEnd={() => { setStatDrag(null); setStatOver(null) }}
            >
              {I.drag()}
            </span>
            <button
              title={t('contentHub.editor.moveStatLeft')}
              disabled={i === 0}
              onClick={(e) => { e.stopPropagation(); editing.moveStat(i, i - 1) }}
            >
              {I.chevronLeft(12)}
            </button>
            <button
              title={t('contentHub.editor.moveStatRight')}
              disabled={i === stats.length - 1}
              onClick={(e) => { e.stopPropagation(); editing.moveStat(i, i + 1) }}
            >
              {I.chevronRight(12)}
            </button>
            <button
              title={t(isButton ? 'contentHub.editor.removeButton' : 'contentHub.editor.removeStat')}
              onClick={(e) => { e.stopPropagation(); editing.removeStat(i) }}
            >
              {I.close(11)}
            </button>
          </div>
        )}
        {isButton ? (
          editing ? (
            <InlineText
              slot={`stat.${i}.label`}
              fallback={stat.label}
              page={page}
              editing={editing}
              as="button"
              className="gcta"
              showLink
              commitOverride={(v) => editing.commitStatText(i, 'label', v)}
            />
          ) : (
            <button className="gcta" onClick={() => openHref(`stat.${i}.label`)}>
              {slotText(`stat.${i}.label`, stat.label).text}
            </button>
          )
        ) : (
          <>
            <InlineText
              slot={`stat.${i}.value`}
              fallback={stat.value}
              page={page}
              editing={editing}
              as="b"
              commitOverride={editing ? (v) => editing.commitStatText(i, 'value', v) : undefined}
            />
            <InlineText
              slot={`stat.${i}.label`}
              fallback={stat.label}
              page={page}
              editing={editing}
              as="span"
              commitOverride={editing ? (v) => editing.commitStatText(i, 'label', v) : undefined}
            />
          </>
        )}
      </div>
    )
  }

  // `tools` swaps the editor hover controls (default: remove-from-topic) so the
  // Q&A resource row can reuse the exact same card markup with its own actions.
  const card = (item: HubItem, tools?: React.ReactNode) => {
    const isVideo = item.content_type === 'video'
    const body = (
      <>
        {editing && (
          <div className="cardtools">
            {tools ?? (
              <button
                title={t('contentHub.editor.removeFromHub')}
                onClick={(e) => {
                  e.stopPropagation()
                  editing.removeItem(item.id)
                }}
              >
                {I.close(12)}
              </button>
            )}
          </div>
        )}
        <div className="gcthumb">
          <ItemCover item={item} iconSize={22} />
          <span className="gcb">{kindLabel(item, t)}</span>
          {isVideo && (
            <span className="gplay"><span>{I.play(16)}</span></span>
          )}
        </div>
        <div className="gcbody">
          <InlineText
            slot={`item.${item.id}.title`}
            fallback={item.title}
            page={page}
            editing={editing}
            as="h5"
            block
            commitOverride={editing ? (v) => editing.commitItemText(item.id, 'title', v) : undefined}
          />
          <InlineText
            slot={`item.${item.id}.desc`}
            fallback={item.description || item.meta || ''}
            page={page}
            editing={editing}
            as="p"
            block
            singleLine={false}
            commitOverride={editing ? (v) => editing.commitItemText(item.id, 'description', v) : undefined}
          />
        </div>
      </>
    )
    if (editing) return <div className="gcard" key={item.id}>{body}</div>
    return (
      <div
        className="gcard"
        key={item.id}
        role={onOpenItem ? 'button' : undefined}
        style={onOpenItem ? { cursor: 'pointer' } : undefined}
        onClick={onOpenItem ? () => onOpenItem(item) : undefined}
      >
        {body}
      </div>
    )
  }

  const listRow = (item: HubItem, i: number) => (
    <div
      className="glrow"
      key={item.id}
      role={!editing && onOpenItem ? 'button' : undefined}
      style={!editing && onOpenItem ? { cursor: 'pointer' } : undefined}
      onClick={!editing && onOpenItem ? () => onOpenItem(item) : undefined}
    >
      <span className="glnum">{String(i + 1).padStart(2, '0')}</span>
      <div style={{ flex: 1, minWidth: 0 }}>
        <InlineText
          slot={`item.${item.id}.title`}
          fallback={item.title}
          page={page}
          editing={editing}
          as="h5"
          className="glt"
          style={{ margin: 0, fontSize: 14.5, fontWeight: 700, color: '#101623' }}
          block
          commitOverride={editing ? (v) => editing.commitItemText(item.id, 'title', v) : undefined}
        />
        <InlineText
          slot={`item.${item.id}.desc`}
          fallback={item.description || item.meta || ''}
          page={page}
          editing={editing}
          as="p"
          style={{ margin: '3px 0 0', fontSize: 12.5, color: '#8792a4' }}
          block
          singleLine={false}
          commitOverride={editing ? (v) => editing.commitItemText(item.id, 'description', v) : undefined}
        />
      </div>
      <span className="gcb" style={{ position: 'static' }}>{kindLabel(item, t)}</span>
      {editing && (
        <button
          className="crm"
          title={t('contentHub.editor.removeFromHub')}
          onClick={(e) => {
            e.stopPropagation()
            editing.removeItem(item.id)
          }}
        >
          {I.close(12)}
        </button>
      )}
    </div>
  )

  // Partner split sections: copy one side, media the other, alternating per
  // visible item (`rev` from the JS index — the editor add-tile sibling and
  // topic-tab filtering would break CSS :nth-child parity).
  const splitRow = (item: HubItem, i: number) => {
    const playable = item.content_type === 'video' || item.content_type === 'embed' || item.source === 'demo'
    const mediaInner = (
      <>
        <ItemCover item={item} iconSize={30} />
        {playable && <span className="gplay"><span>{I.play(16)}</span></span>}
      </>
    )
    return (
      <div className={`gsplit${i % 2 ? ' rev' : ''}`} key={item.id}>
        {editing && (
          <div className="cardtools">
            <button
              title={t('contentHub.editor.removeFromHub')}
              onClick={(e) => {
                e.stopPropagation()
                editing.removeItem(item.id)
              }}
            >
              {I.close(12)}
            </button>
          </div>
        )}
        <div className="gsplit-copy">
          <span className="gsplit-kind">{kindLabel(item, t)}</span>
          <InlineText
            slot={`item.${item.id}.title`}
            fallback={item.title}
            page={page}
            editing={editing}
            as="h4"
            className="gsplit-t"
            block
            commitOverride={editing ? (v) => editing.commitItemText(item.id, 'title', v) : undefined}
          />
          <InlineText
            slot={`item.${item.id}.desc`}
            fallback={item.description || item.meta || (editing ? t('contentHub.canvas.splitBodyPlaceholder') : '')}
            page={page}
            editing={editing}
            as="p"
            className="gsplit-d"
            block
            singleLine={false}
            commitOverride={editing ? (v) => editing.commitItemText(item.id, 'description', v) : undefined}
          />
        </div>
        {!editing && onOpenItem ? (
          <button className="gsplit-media" aria-label={item.title} onClick={() => onOpenItem(item)}>
            {mediaInner}
          </button>
        ) : (
          <div className="gsplit-media">{mediaInner}</div>
        )}
      </div>
    )
  }

  const qaCard = (item: HubItem) => {
    const inner = (
      <>
        <div className="gcthumb">
          <ItemCover item={item} iconSize={18} />
          <span className="gcb">{kindLabel(item, t)}</span>
          {item.content_type === 'video' && (
            <span className="gplay"><span>{I.play(14)}</span></span>
          )}
        </div>
        <div className="gcbody"><h5>{item.title}</h5></div>
      </>
    )
    if (!editing && onOpenItem) {
      return (
        <button className="gqa-card" aria-label={item.title} onClick={() => onOpenItem(item)}>
          {inner}
        </button>
      )
    }
    return <div className="gqa-card">{inner}</div>
  }

  // Resource tiles under the Q&A accordion — the shared card markup with
  // reorder/remove controls scoped to content.qaAssets.
  const qaAssetCard = (item: HubItem, i: number, total: number) =>
    card(
      item,
      editing ? (
        <>
          <button
            title={t('contentHub.editor.moveStatLeft')}
            disabled={i === 0}
            onClick={(e) => { e.stopPropagation(); editing.moveQaSectionAsset(i, i - 1) }}
          >
            {I.chevronLeft(12)}
          </button>
          <button
            title={t('contentHub.editor.moveStatRight')}
            disabled={i === total - 1}
            onClick={(e) => { e.stopPropagation(); editing.moveQaSectionAsset(i, i + 1) }}
          >
            {I.chevronRight(12)}
          </button>
          <button
            title={t('contentHub.editor.removeQaAsset')}
            onClick={(e) => { e.stopPropagation(); editing.removeQaSectionAsset(item.id) }}
          >
            {I.close(12)}
          </button>
        </>
      ) : undefined,
    )

  // Q&A split divider drag (editor only): clamped fraction of the row width,
  // committed per mousemove; HubEditor coalesces the burst into one undo entry.
  const clampSplit = (r: number) => Math.min(0.8, Math.max(0.2, r))
  const beginQaSplit = (entryId: string, e: React.MouseEvent) => {
    if (!editing) return
    e.preventDefault()
    e.stopPropagation()
    const row = (e.currentTarget as HTMLElement).parentElement
    if (!row) return
    const rect = row.getBoundingClientRect()
    const move = (ev: MouseEvent) => {
      const r = clampSplit((ev.clientX - rect.left) / rect.width)
      editing.setQaSplit(entryId, Math.round(r * 100) / 100)
    }
    const up = () => {
      window.removeEventListener('mousemove', move)
      window.removeEventListener('mouseup', up)
    }
    window.addEventListener('mousemove', move)
    window.addEventListener('mouseup', up)
  }

  const qaRow = (tp: HubTopic, entry: HubQaEntry, i: number) => {
    const open = qaOpen(entry.id)
    const count = tp.qa?.length ?? 0
    return (
      <div className={`gqa-item ${open ? 'on' : ''}`} key={entry.id}>
        <div
          className="gqa-q"
          role={!editing ? 'button' : undefined}
          aria-expanded={open}
          tabIndex={!editing ? 0 : undefined}
          style={!editing ? { cursor: 'pointer' } : undefined}
          onClick={!editing ? () => qaToggle(entry.id) : undefined}
          onKeyDown={!editing ? (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); qaToggle(entry.id) } } : undefined}
        >
          {editing && (
            <div className="qatools">
              <button
                title={t('contentHub.editor.moveQuestionUp')}
                disabled={i === 0}
                onClick={(e) => { e.stopPropagation(); editing.moveQaEntry(tp.id, entry.id, -1) }}
              >
                {I.chevronUp(12)}
              </button>
              <button
                title={t('contentHub.editor.moveQuestionDown')}
                disabled={i === count - 1}
                onClick={(e) => { e.stopPropagation(); editing.moveQaEntry(tp.id, entry.id, 1) }}
              >
                {I.chevronDown(12)}
              </button>
              <button
                title={t(entry.item ? 'contentHub.editor.detachAnswerAsset' : 'contentHub.editor.attachAnswerAsset')}
                onClick={(e) => {
                  e.stopPropagation()
                  if (entry.item) editing.detachQaAsset(entry.id)
                  else editing.attachQaAsset(entry.id)
                }}
              >
                {I.library(12)}
              </button>
              <button
                title={t('contentHub.editor.removeQuestion')}
                onClick={(e) => { e.stopPropagation(); editing.removeQaEntry(entry.id) }}
              >
                {I.close(11)}
              </button>
            </div>
          )}
          <InlineText
            slot={`qa.${entry.id}.q`}
            fallback={entry.q}
            page={page}
            editing={editing}
            as="h5"
            className="gqa-qt"
            block
            commitOverride={editing ? (v) => editing.commitQaText(entry.id, 'q', v) : undefined}
          />
          <span
            className={`gqa-chev ${open ? 'dn' : ''}`}
            onClick={editing ? (e) => { e.stopPropagation(); qaToggle(entry.id) } : undefined}
          >
            {I.chevronDown(14)}
          </span>
        </div>
        {open && (
          <div
            className={`gqa-a ${entry.item ? 'split' : ''}`}
            style={entry.item ? ({ '--qa-split': `${Math.round(clampSplit(entry.split ?? 0.5) * 100)}%` } as React.CSSProperties) : undefined}
          >
            <RichInlineText
              slot={`qa.${entry.id}.a`}
              value={entry.a}
              page={page}
              editing={editing}
              className="gqa-at"
              commit={editing ? (v) => editing.commitQaText(entry.id, 'a', v) : undefined}
            />
            {entry.item && (
              <>
                {editing ? (
                  <div
                    className="gqa-div edit"
                    role="separator"
                    aria-orientation="vertical"
                    aria-label={t('contentHub.editor.resizeSplit')}
                    title={t('contentHub.editor.resizeSplit')}
                    onMouseDown={(e) => beginQaSplit(entry.id, e)}
                    onClick={(e) => e.stopPropagation()}
                  />
                ) : (
                  <div className="gqa-div" aria-hidden="true" />
                )}
                <div className="gqa-media">{qaCard(entry.item)}</div>
              </>
            )}
          </div>
        )}
      </div>
    )
  }

  // The topic pill row, shared by the grid and Q&A templates — identical
  // markup, only the count source differs (videos vs questions).
  const tabRow = (countOf: (tp: HubTopic) => number, totalCount: number) =>
    showTabs ? (
      <div className="gtabs" role="tablist">
        {showAllTab && (
          <button
            type="button"
            role="tab"
            aria-selected={!activeTopic}
            className={`gtab ${!activeTopic ? 'on' : ''}`}
            onClick={(e) => { e.stopPropagation(); setActiveId(null) }}
          >
            {t('contentHub.canvas.allTab')}
            <span className="gtcount">{totalCount}</span>
          </button>
        )}
        {tabTopics.map((tp) => (
          <button
            type="button"
            role="tab"
            key={tp.id}
            aria-selected={activeTopic?.id === tp.id}
            className={`gtab ${activeTopic?.id === tp.id ? 'on' : ''}`}
            onClick={(e) => { e.stopPropagation(); setActiveId(tp.id) }}
          >
            {tp.name}
            <span className="gtcount">{countOf(tp)}</span>
          </button>
        ))}
      </div>
    ) : null

  // Partner logo row — standalone strip above the hero, or centered inside it
  // when the template sets logoHero.
  const logoRow = (
    <div className="glogos">
      {partnerLogos.length > 0 ? (
        partnerLogos.map((l, i) => (
          <Fragment key={i}>
            {i > 0 && <span className="glplus" aria-hidden="true">+</span>}
            <span className="glimg"><img src={l.url} alt={l.name ?? ''} /></span>
          </Fragment>
        ))
      ) : (
        <span className="glempty">{t('contentHub.canvas.logoRowPlaceholder')}</span>
      )}
    </div>
  )

  const heroText = (
    <div>
      {text('hero.eyebrow', t('contentHub.canvas.heroEyebrow', { name: brandName }), { as: 'div', className: 'gheyebrow', block: true })}
      {text('hero.h1', t('contentHub.canvas.heroH1'), { as: 'h1', className: 'gh1', block: true })}
      {text('hero.lede', t('contentHub.canvas.heroLede'), { as: 'p', className: 'ghp', block: true, singleLine: false })}
      <div className="ghbtns">
        {editing ? (
          <>
            {text('hero.ctaPrimary', t('contentHub.canvas.ctaPrimary'), { as: 'button', className: 'gctabig' })}
            {text('hero.ctaSecondary', t('contentHub.canvas.ctaSecondary'), { as: 'button', className: 'gsec' })}
          </>
        ) : (
          <>
            {!isHidden('hero.ctaPrimary') && (
              <button className="gctabig" onClick={startTour}>{slotText('hero.ctaPrimary', t('contentHub.canvas.ctaPrimary')).text}</button>
            )}
            {!isHidden('hero.ctaSecondary') && (
              <button className="gsec" onClick={() => openHref('hero.ctaSecondary')}>{slotText('hero.ctaSecondary', t('contentHub.canvas.ctaSecondary')).text}</button>
            )}
          </>
        )}
      </div>
    </div>
  )

  const heroMediaInner = heroItem ? (
    <ItemCover item={heroItem} iconSize={34} label />
  ) : (
    <span>{t('contentHub.canvas.heroMediaPlaceholder')}</span>
  )
  const heroMediaBox = !editing && onOpenItem && heroItem ? (
    <button className="ghero-media" onClick={() => onOpenItem(heroItem)} aria-label={heroItem.title}>
      {heroMediaInner}
      {heroPlayable && <span className="gplay"><span>{I.play(18)}</span></span>}
    </button>
  ) : (
    <div className="ghero-media">{heroMediaInner}</div>
  )

  return (
    <div className="gal" style={{ ...accentStyle(brand), ...typefaceStyle(brand) }} onClick={editing ? () => { editing.select(null); setAddOpen(false) } : undefined}>
      <div className="gnav">
        <div className="glogo">
          <span className="glmark">
            {brand.logo_url ? <img src={brand.logo_url} alt="" /> : brandInitial(brandName)}
          </span>
          {text('nav.brand', brandName)}
        </div>
        {editing ? (
          text('nav.cta', t('contentHub.canvas.navCta'), { as: 'button', className: 'gcta' })
        ) : (
          !isHidden('nav.cta') && <button className="gcta" onClick={() => openHref('nav.cta')}>{slotText('nav.cta', t('contentHub.canvas.navCta')).text}</button>
        )}
      </div>

      {tpl.showLogos && !tpl.logoHero && (partnerLogos.length > 0 || editing) && logoRow}

      {tpl.logoHero ? (
        <div className="ghero logohero">
          {(partnerLogos.length > 0 || editing) && logoRow}
          {text('hero.lede', t('contentHub.canvas.partnerLede'), { as: 'p', className: 'ghp', block: true, singleLine: false, defaultAlign: 'center' })}
          {text('hero.h1', t('contentHub.canvas.heroH1'), { as: 'h1', className: 'gh1', block: true, defaultAlign: 'center' })}
        </div>
      ) : (
        <div className="ghero" style={tpl.compactHero ? { paddingTop: 38, paddingBottom: 30 } : undefined}>
          {tpl.heroMediaFirst ? (
            <>
              {heroMediaBox}
              {heroText}
            </>
          ) : (
            <>
              {heroText}
              {heroMediaBox}
            </>
          )}
        </div>
      )}

      {showStats && (
        <div className="gband">
          {stats.map(statCell)}
          {editing && stats.length < MAX_BAND_ITEMS && (
            <span style={{ position: 'relative' }}>
              <button
                className="gstatadd"
                title={t('contentHub.editor.addBandItem')}
                aria-haspopup="menu"
                aria-expanded={addOpen}
                onClick={(e) => { e.stopPropagation(); setAddOpen((o) => !o) }}
              >
                {I.plus(14)}
              </button>
              {addOpen && (
                <div className="elinkpop" role="menu" onClick={(e) => e.stopPropagation()}>
                  <button
                    className="elrow"
                    role="menuitem"
                    onClick={() => { editing.addStat('stat'); setAddOpen(false) }}
                  >
                    {I.views(13)}
                    {t('contentHub.editor.addMetricOption')}
                  </button>
                  <button
                    className="elrow"
                    role="menuitem"
                    onClick={() => { editing.addStat('button'); setAddOpen(false) }}
                  >
                    {I.link2(13)}
                    {t('contentHub.editor.addButtonOption')}
                  </button>
                </div>
              )}
            </span>
          )}
        </div>
      )}

      {tpl.showGrid && (
        <div className="gcontent" ref={gridRef}>
          {text('grid.title', t('contentHub.canvas.gridTitle'), { as: 'h3', className: 'gtitle', block: true })}
          {text('grid.subtitle', t('contentHub.canvas.gridSubtitle', { count: items.length }), { as: 'p', className: 'gcsub', block: true })}
          {tabRow((tp) => tp.videos.length, items.length)}
          {tpl.splitSections ? (
            <div className="gsecs">
              {gridItems.map(splitRow)}
              {editing && (
                <button className="addtile" style={{ minHeight: 72, flexDirection: 'row' }} onClick={(e) => { e.stopPropagation(); editing.openPicker(activeTopic?.id ?? null) }}>
                  {I.plus(16)}
                  {t('contentHub.editor.addContent')}
                </button>
              )}
            </div>
          ) : tpl.gridAsList ? (
            <div className="glist">
              {gridItems.map(listRow)}
              {editing && (
                <button className="addtile" style={{ minHeight: 64, flexDirection: 'row' }} onClick={(e) => { e.stopPropagation(); editing.openPicker(activeTopic?.id ?? null) }}>
                  {I.plus(16)}
                  {t('contentHub.editor.addContent')}
                </button>
              )}
            </div>
          ) : (
            <div className={tpl.bentoGrid ? 'ggrid bento' : 'ggrid'}>
              {gridItems.map((it) => card(it))}
              {editing && (
                <button className="addtile" onClick={(e) => { e.stopPropagation(); editing.openPicker(activeTopic?.id ?? null) }}>
                  {I.plus(20)}
                  {t('contentHub.editor.addContent')}
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {tpl.showQa && (editing || qaTopics.length > 0) && (
        <div className="gcontent" ref={gridRef}>
          {text('qa.title', t('contentHub.canvas.qaTitle'), { as: 'h3', className: 'gtitle', block: true })}
          {text('qa.subtitle', t('contentHub.canvas.qaSubtitle'), { as: 'p', className: 'gcsub', block: true })}
          {tabRow((tp) => tp.qa?.length ?? 0, qaTopics.reduce((n, tp) => n + (tp.qa?.length ?? 0), 0))}
          {qaSections.map((tp) => (
            <div className="gqa-sec" key={tp.id}>
              {!qaFiltered && <h4 className="gqa-secname">{tp.name}</h4>}
              {(tp.qa ?? []).map((entry, i) => qaRow(tp, entry, i))}
              {editing && (
                <button
                  className="addtile"
                  style={{ minHeight: 52, flexDirection: 'row', width: '100%' }}
                  onClick={(e) => { e.stopPropagation(); editing.addQaEntry(tp.id) }}
                >
                  {I.plus(14)}
                  {t('contentHub.editor.addQuestion')}
                </button>
              )}
            </div>
          ))}
          {editing && allTopics.length === 0 && <p className="gcsub">{t('contentHub.editor.qaEmptyHint')}</p>}
          {(editing || (snapshot.content?.qaAssets?.length ?? 0) > 0) && (
            <div className="gqa-assets">
              {text('qaAssets.title', t('contentHub.canvas.qaAssetsTitle'), { as: 'h4', className: 'gqa-secname', block: true })}
              <div className="ggrid qassets">
                {(snapshot.content?.qaAssets ?? []).map((item, i, arr) => qaAssetCard(item, i, arr.length))}
                {editing && (snapshot.content?.qaAssets?.length ?? 0) < MAX_QA_ASSETS && (
                  <button className="addtile qat" onClick={(e) => { e.stopPropagation(); editing.addQaSectionAsset() }}>
                    {I.plus(18)}
                    {t('contentHub.editor.addQaAsset')}
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {tpl.showClosing && (
        <div className="gclose">
          {text('closing.h', t('contentHub.canvas.closingH'), { as: 'h3', block: true, defaultAlign: 'center' })}
          {text('closing.p', t('contentHub.canvas.closingP', { name: brandName }), { as: 'p', block: true, singleLine: false, defaultAlign: 'center' })}
          {editing ? (
            <div style={{ marginTop: 20 }}>
              {text('closing.cta', t('contentHub.canvas.navCta'), { as: 'button', className: 'gctabig' })}
            </div>
          ) : (
            !isHidden('closing.cta') && (
              <button className="gctabig" style={{ marginTop: 20 }} onClick={() => openHref('closing.cta')}>
                {slotText('closing.cta', t('contentHub.canvas.navCta')).text}
              </button>
            )
          )}
        </div>
      )}

      {(showFooter || showPoweredBy) && (
        <div className="gfoot">
          {showFooter && <span>{t('contentHub.canvas.footerPrivate', { year: new Date().getFullYear() })}</span>}
          {showPoweredBy && (
            <span className="pw">
              {I.layers(14)}
              {t('contentHub.player.poweredBy')}
            </span>
          )}
        </div>
      )}
    </div>
  )
}
