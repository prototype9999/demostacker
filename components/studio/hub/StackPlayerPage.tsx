'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { HubItem, HubSnapshot, HubTopic } from '@/lib/studio/hub-types'
import ContentViewer from '@/components/ContentViewer'
import { accentStyle, brandInitial, initialsOf } from './hub-theme'
import { kindLabel } from './CollectionPage'
import { HubIcons as I } from './hub-icons'
import { BoothRibbon, LeadCaptureBar, useIdleCountdown } from './BoothExtras'

export type StackMode = 'guided' | 'booth'

/**
 * The buyer-facing guided stack player (brand bar, topic rail with real
 * progress, media stage, current-topic item list, Previous/Next). Booth mode
 * adds the welcome ribbon with a live idle-reset countdown, bigger touch
 * targets and the lead-capture bar. Used by the in-studio preview and the
 * public /s hub share view.
 */
export default function StackPlayerPage({
  snapshot,
  mode,
  presenterName,
  viewedKey,
  onItemView,
  onItemProgress,
  onCompleted,
  onLeadCapture,
}: {
  snapshot: HubSnapshot
  mode: StackMode
  /** Shown as "Presented by …" in guided mode. */
  presenterName?: string | null
  /** localStorage key scope for the per-session viewed set (share token / hub id). */
  viewedKey: string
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
  const topics = useMemo(
    () => (snapshot.content?.topics ?? []).filter((tp) => (tp.videos?.length ?? 0) > 0),
    [snapshot],
  )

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
  const [playing, setPlaying] = useState(true)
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
      setPlaying(true)
      setMuted(false) // a real tap — sound is allowed from here on
      persistViewed(new Set(viewed).add(topic.id))
      viewCount.current += 1
      onItemView?.(viewCount.current, topic.videos[0] ?? undefined, topic)
    },
    [topics, viewed, persistViewed, onItemView],
  )

  const openItem = useCallback(
    (it: HubItem) => {
      setItem(it)
      setPlaying(true)
      setMuted(false)
      viewCount.current += 1
      onItemView?.(viewCount.current, it, topics[topicIdx])
    },
    [onItemView, topics, topicIdx],
  )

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

  // Keep the current item valid when the snapshot changes underneath us.
  useEffect(() => {
    if (!item) return
    const exists = topics.some((tp) => tp.videos.some((v) => v.id === item.id))
    if (!exists) {
      setTopicIdx(0)
      setItem(topics[0]?.videos[0] ?? null)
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
      <div className="sv" style={accentStyle(brand)}>
        <div className="svtop">
          <span className="svmark">{brand.logo_url ? <img src={brand.logo_url} alt="" /> : brandInitial(brandName)}</span>
          <span className="svbrand">{brandName}</span>
        </div>
        <p style={{ padding: '40px 24px', color: 'var(--text-muted)', fontSize: 14 }}>{t('contentHub.player.empty')}</p>
      </div>
    )
  }

  return (
    <div ref={rootRef} className={`sv ${mode === 'booth' ? 'booth' : ''}`} style={accentStyle(brand)}>
      <div className="svtop">
        <span className="svmark">{brand.logo_url ? <img src={brand.logo_url} alt="" /> : brandInitial(brandName)}</span>
        <span className="svbrand">{brandName}</span>
        <span className="svtag">{t('contentHub.player.guidedBy')}</span>
      </div>

      {mode === 'booth' && <BoothRibbon secondsLeft={idleLeft} />}

      <div className="svbody">
        {/* Topic rail */}
        <aside className="svrail">
          <div className="svrhd">
            <span className="e">{t('contentHub.player.inThisStack')}</span>
            <span className="s">{t('contentHub.player.progressViewed', { viewed: viewedCount, total: topics.length })}</span>
          </div>
          <div className="svbar"><i style={{ width: `${progressPct}%` }} /></div>
          <div className="svcards">
            {topics.map((tp, i) => {
              const on = i === topicIdx
              const done = viewed.has(tp.id) && !on
              return (
                <button key={tp.id} className={`svcard ${on ? 'on' : ''}`} onClick={() => openTopic(i)}>
                  <span className="svcn">{done ? I.check(15) : num(i)}</span>
                  <div className="cm">
                    <div className="nm">{tp.name}</div>
                    <div className="mt">
                      {t('contentHub.player.itemsCount', { count: tp.videos.length })}
                      {on ? ` · ${t('contentHub.player.nowViewing')}` : done ? ` · ${t('contentHub.player.viewedLabel')}` : ''}
                    </div>
                  </div>
                  {on && <span className="svchk">{I.chevronRight()}</span>}
                </button>
              )
            })}
          </div>
        </aside>

        {/* Main column */}
        <div className="svmain">
          <div className="svview">
            {item?.url ? (
              <div className="svmedia has-content" style={{ position: 'relative' }}>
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
              <div className="svmedia">
                <span className="svnow">{t('contentHub.player.nowPlaying')}</span>
                <button className="svplay" onClick={() => setPlaying(true)}>{I.play(24)}</button>
                {item?.url && <span className="svmedlabel">{item.url}</span>}
              </div>
            )}
            <div className="svmeta">
              <h2>{item?.title ?? topic.name}</h2>
              {item?.description && <p>{item.description}</p>}
            </div>
          </div>

          {/* Current topic items */}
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
                      {it.thumbnail_url ? <img src={it.thumbnail_url} alt="" /> : isVideo ? <span className="pl">{I.play(15)}</span> : I.link(16)}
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
          {mode === 'guided' && (
            <div className="svnav" style={{ justifyContent: 'flex-end' }}>
              <span className="svpw">
                {I.layers(14)}
                {t('contentHub.player.poweredBy')}
              </span>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
