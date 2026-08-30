'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import clsx from 'clsx'
import { useTranslation } from 'react-i18next'
import type { HubItem, HubSnapshot, HubTopic } from '@/lib/studio/hub-types'
import ContentViewer from '@/components/ContentViewer'
import { accentStyle, brandInitial, initialsOf, kindLabel } from './hub-theme'
import { typefaceStyle, useHubTypeface } from './hub-fonts'
import { HubIcons as I } from './hub-icons'
import ItemCover from './ItemCover'
import { BoothRibbon, LeadCaptureBar, useIdleCountdown } from './BoothExtras'

export type StackMode = 'guided' | 'booth'

/**
 * The buyer-facing guided stack player (brand bar, topic rail with real
 * progress, media stage, current-topic item list, Previous/Next). Booth mode
 * adds the welcome ribbon with a live idle-reset countdown, bigger touch
 * targets and the lead-capture bar. Used by the in-studio preview and the
 * public /s hub share view.
 *
 * Brand-driven layout: `stack_topics` places the rail left (default), right or
 * as a horizontal bar below the content; `stack_items` renders the current
 * topic's items either as the separate card (split, default) or nested under
 * the active rail card. Bottom placement always splits.
 */
export default function StackPlayerPage({
  snapshot,
  mode,
  presenterName,
  viewedKey,
  focusTopic,
  navSlot,
  onItemView,
  onItemProgress,
  onCompleted,
  onLeadCapture,
}: {
  snapshot: HubSnapshot
  mode: StackMode
  /** Shown as "Presented by …" in guided mode. */
  presenterName?: string | null
  /** Extra right-aligned content in the brand bar (presentation-mode nav). */
  navSlot?: React.ReactNode
  /** localStorage key scope for the per-session viewed set (share token / hub id). */
  viewedKey: string
  /** Editor-controlled focus: opens the topic when the nonce changes (optional). */
  focusTopic?: { id: string; nonce: number } | null
  /** Fired with a monotonically increasing index each time an item is opened,
   *  plus the item itself and its topic when known (share analytics). */
  onItemView?: (index: number, item?: HubItem, topic?: HubTopic) => void
  /** Video playback progress for the current item, as a 0..1 fraction. */
  onItemProgress?: (item: HubItem, fraction: number) => void
  /** Fired once, the first time every topic has been viewed. */
  onCompleted?: () => void
  /** Booth lead capture sink; 'preview' shows the preview-only notice. */
  onLeadCapture?: (email: string) => Promise<'ok' | 'preview'>
}) {
  const { t } = useTranslation()
  const brand = snapshot.brand ?? {}
  const brandName = brand.brand_name || snapshot.name
  useHubTypeface(brand.typeface)
  const rootStyle = { ...accentStyle(brand), ...typefaceStyle(brand) }
  const topics = useMemo(
    () => (snapshot.content?.topics ?? []).filter((tp) => (tp.videos?.length ?? 0) > 0),
    [snapshot],
  )

  // Brand-driven layout + page options (absent fields keep the pre-existing look).
  const placement = brand.stack_topics ?? 'left'
  const itemsMode = placement === 'bottom' ? 'split' : (brand.stack_items ?? 'split')
  const showProgress = brand.show_progress !== false && placement !== 'bottom'
  const autoplay = mode === 'booth' || brand.autoplay !== false
  const showFooter = brand.show_footer !== false
  const showPoweredBy = brand.show_powered_by !== false

  const storageKey = `demostacker_hub_viewed:${viewedKey}`
  const [topicIdx, setTopicIdx] = useState(0)
  const [item, setItem] = useState<HubItem | null>(topics[0]?.videos[0] ?? null)
  const [viewed, setViewed] = useState<Set<string>>(() => {
    try {
      const raw = sessionStorage.getItem(storageKey)
      if (raw) return new Set(JSON.parse(raw) as string[])
    } catch {}
    return new Set(topics[0] ? [topics[0].id] : [])
  })
  const [playing, setPlaying] = useState(autoplay)
  // Booth (unattended) starts muted so browsers allow the autoplay; the first
  // real tap unmutes. Guided mode is presenter-driven and never muted.
  const [muted, setMuted] = useState(mode === 'booth')
  const viewCount = useRef(0)
  const rootRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    setMuted(mode === 'booth')
  }, [mode])

  const persistViewed = useCallback(
    (next: Set<string>) => {
      setViewed(next)
      try {
        sessionStorage.setItem(storageKey, JSON.stringify(Array.from(next)))
      } catch {}
    },
    [storageKey],
  )

  const openTopic = useCallback(
    (idx: number) => {
      const topic = topics[idx]
      if (!topic) return
      setTopicIdx(idx)
      setItem(topic.videos[0] ?? null)
      setPlaying(autoplay)
      setMuted(false) // a real tap — sound is allowed from here on
      persistViewed(new Set(viewed).add(topic.id))
      viewCount.current += 1
      onItemView?.(viewCount.current, topic.videos[0] ?? undefined, topic)
    },
    [topics, viewed, persistViewed, onItemView, autoplay],
  )

  const openItem = useCallback(
    (it: HubItem) => {
      setItem(it)
      setPlaying(true) // a direct item tap is explicit intent — play even with autoplay off
      setMuted(false)
      viewCount.current += 1
      onItemView?.(viewCount.current, it, topics[topicIdx])
    },
    [onItemView, topics, topicIdx],
  )

  // Live feedback when the editor flips the autoplay toggle off (never force-play on).
  useEffect(() => {
    if (!autoplay) setPlaying(false)
  }, [autoplay])

  // Editor-controlled focus: the sidebar accordion opens a topic in the preview.
  const focusHandled = useRef(0)
  useEffect(() => {
    if (!focusTopic || focusTopic.nonce === focusHandled.current) return
    focusHandled.current = focusTopic.nonce
    const idx = topics.findIndex((tp) => tp.id === focusTopic.id)
    if (idx >= 0) openTopic(idx)
  }, [focusTopic, topics, openTopic])

  // Completion = every topic viewed at least once (fires a single time).
  const completedRef = useRef(false)
  useEffect(() => {
    if (completedRef.current || !onCompleted || topics.length === 0) return
    if (topics.every((tp) => viewed.has(tp.id))) {
      completedRef.current = true
      onCompleted()
    }
  }, [viewed, topics, onCompleted])

  const resetBooth = useCallback(() => {
    setTopicIdx(0)
    setItem(topics[0]?.videos[0] ?? null)
    setPlaying(true)
    // The idle reset is not a user gesture — go back to muted so the attract
    // loop keeps auto-playing under browser autoplay policy.
    setMuted(true)
    persistViewed(new Set(topics[0] ? [topics[0].id] : []))
  }, [topics, persistViewed])

  const idleLeft = useIdleCountdown(mode === 'booth', rootRef, resetBooth)

  // Keep the current item valid when the snapshot changes underneath us —
  // gone means restart at the top; still present means re-read it so edits
  // (an item retitled in the sidebar) show without switching items.
  useEffect(() => {
    if (!item) return
    const live = topics.flatMap((tp) => tp.videos).find((v) => v.id === item.id)
    if (!live) {
      setTopicIdx(0)
      setItem(topics[0]?.videos[0] ?? null)
    } else if (live !== item) {
      setItem(live)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [topics])

  const topic = topics[topicIdx]
  const viewedCount = topics.filter((tp) => viewed.has(tp.id)).length
  const progressPct = topics.length ? Math.round((viewedCount / topics.length) * 100) : 0
  const nextTopic = topics[topicIdx + 1]
  const num = (i: number) => String(i + 1).padStart(2, '0')

  if (topics.length === 0) {
    return (
      <div className="sv" style={rootStyle}>
        <div className="svtop">
          <span className="svmark">{brand.logo_url ? <img src={brand.logo_url} alt="" /> : brandInitial(brandName)}</span>
          <span className="svbrand">{brandName}</span>
          {navSlot && <div style={{ marginLeft: 'auto' }}>{navSlot}</div>}
        </div>
        <p style={{ padding: '40px 24px', color: 'var(--text-muted)', fontSize: 14 }}>{t('contentHub.player.empty')}</p>
      </div>
    )
  }

  return (
    <div ref={rootRef} className={`sv ${mode === 'booth' ? 'booth' : ''}`} style={rootStyle}>
      <div className="svtop">
        <span className="svmark">{brand.logo_url ? <img src={brand.logo_url} alt="" /> : brandInitial(brandName)}</span>
        <span className="svbrand">{brandName}</span>
        {navSlot && <div style={{ marginLeft: 'auto' }}>{navSlot}</div>}
      </div>

      {mode === 'booth' && <BoothRibbon secondsLeft={idleLeft} />}

      <div className={clsx('svbody', placement === 'right' && 'flip', placement === 'bottom' && 'stackv')}>
        {/* Topic rail */}
        <aside className="svrail">
          <div className="svrhd">
            <span className="e">{t('contentHub.player.inThisStack')}</span>
            <span className="s">{t('contentHub.player.progressViewed', { viewed: viewedCount, total: topics.length })}</span>
          </div>
          {showProgress && <div className="svbar"><i style={{ width: `${progressPct}%` }} /></div>}
          <div className="svcards">
            {topics.map((tp, i) => {
              const on = i === topicIdx
              const done = viewed.has(tp.id) && !on
              return (
                <div key={tp.id} className="svtg">
                  <button className={`svcard ${on ? 'on' : ''}`} onClick={() => openTopic(i)}>
                    <span className="svcn">{done ? I.check(15) : num(i)}</span>
                    <div className="cm">
                      <div className="nm">{tp.name}</div>
                      <div className="mt">
                        {t('contentHub.player.itemsCount', { count: tp.videos.length })}
                        {on ? ` · ${t('contentHub.player.nowViewing')}` : done ? ` · ${t('contentHub.player.viewedLabel')}` : ''}
                      </div>
                    </div>
                    {on && <span className="svchk">{itemsMode === 'nested' ? I.chevronDown(16) : I.chevronRight()}</span>}
                  </button>
                  {itemsMode === 'nested' && on && (
                    <div className="svsub">
                      {tp.videos.map((it) => (
                        <button key={it.id} className={`svsubitem ${it.id === item?.id ? 'now' : ''}`} onClick={() => openItem(it)}>
                          {it.content_type === 'video' ? I.play(13) : I.link(13)}
                          <span className="sinm">{it.title}</span>
                          {it.meta && <span className="svdur">{it.meta}</span>}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        </aside>

        {/* Main column */}
        <div className="svmain">
          <div className="svview">
            {item?.url ? (
              <div className={clsx('svmedia', 'has-content', placement === 'bottom' && 'tall')} style={{ position: 'relative' }}>
                <span className="svnow">{t('contentHub.player.nowPlaying')}</span>
                <ContentViewer
                  item={item}
                  playing={playing}
                  loop={false}
                  muted={muted}
                  onPause={() => setPlaying(false)}
                  onPlay={() => setPlaying(true)}
                  onEnded={() => setPlaying(false)}
                  onProgress={onItemProgress ? (fraction) => onItemProgress(item, fraction) : undefined}
                />
              </div>
            ) : (
              <div className={clsx('svmedia', placement === 'bottom' && 'tall')}>
                <span className="svnow">{t('contentHub.player.nowPlaying')}</span>
                <button className="svplay" onClick={() => setPlaying(true)}>{I.play(24)}</button>
                {item?.url && <span className="svmedlabel">{item.url}</span>}
              </div>
            )}
            <div className="svmeta">
              <h2>{item?.title ?? topic.name}</h2>
              {item?.description && <p>{item.description}</p>}
              {item?.source === 'external' && item.url && (
                // Sites that refuse to be iframed show a blank stage — always
                // offer the real destination in a new tab.
                <a className="svext" href={item.url} target="_blank" rel="noreferrer">
                  {t('contentHub.player.openExternal')} {I.arrowRight(13)}
                </a>
              )}
            </div>
          </div>

          {/* Current topic items (split mode; nested renders them in the rail) */}
          {itemsMode === 'split' && (
            <div className="svsec">
              <div className="svsechd">
                <span className="svsecn">{num(topicIdx)}</span>
                <b>{topic.name}</b>
                <span className="svcount">
                  <b>{topic.videos.length}</b> {t('contentHub.list.items', { count: topic.videos.length })}
                </span>
              </div>
              <div className="svitems">
                {topic.videos.map((it) => {
                  const now = it.id === item?.id
                  const isVideo = it.content_type === 'video'
                  return (
                    <button key={it.id} className={`svitem ${now ? 'now' : ''}`} onClick={() => openItem(it)}>
                      <span className="svthumb">
                        <ItemCover item={it} iconSize={14} />
                      </span>
                      <span className="inm">{it.title}</span>
                      {it.meta && <span className="svdur">{it.meta}</span>}
                      <span className={`tv ${isVideo ? 'video' : it.content_type === 'embed' ? 'link' : 'story'}`}>
                        {isVideo ? I.video() : I.link(12)}
                        {kindLabel(it, t)}
                      </span>
                    </button>
                  )
                })}
              </div>
            </div>
          )}

          {/* Booth: lead capture */}
          {mode === 'booth' && onLeadCapture && <LeadCaptureBar onCapture={onLeadCapture} />}

          {/* Prev / next */}
          <div className="svnav">
            <button className="svbtn" disabled={topicIdx === 0} onClick={() => openTopic(topicIdx - 1)}>
              {I.chevronLeft()}
              {t('contentHub.player.previous')}
            </button>
            <div className="f1" />
            {mode === 'guided' && presenterName && (
              <div className="svpresent">
                <span className="svav">{initialsOf(presenterName)}</span>
                {t('contentHub.player.presentedBy', { name: presenterName })}
              </div>
            )}
            <button className="svbtn primary" disabled={!nextTopic} onClick={() => openTopic(topicIdx + 1)}>
              {nextTopic
                ? mode === 'guided'
                  ? t('contentHub.player.nextNamed', { name: nextTopic.name })
                  : t('contentHub.player.nextTopic')
                : t('contentHub.player.nextTopic')}
              {I.chevronRight()}
            </button>
          </div>
        </div>
      </div>

      {(showFooter || showPoweredBy) && (
        <div className="svfoot">
          {showFooter && (
            <span>{t('contentHub.canvas.footerPrivate', { year: new Date().getFullYear() })}</span>
          )}
          {showPoweredBy && (
            <span className="svpw" style={showFooter ? undefined : { marginLeft: 'auto' }}>
              {I.layers(14)}
              {t('contentHub.player.poweredBy')}
            </span>
          )}
        </div>
      )}
    </div>
  )
}
