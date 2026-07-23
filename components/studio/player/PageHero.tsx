'use client'

import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { ReactNode } from 'react'
import type { PageLayout, TextFormat } from '@/lib/studio/types'
import { DEFAULT_PAGE_BG } from '@/lib/studio/types'
import { textFormatStyle } from '@/lib/studio/text-format'
import { videoEmbedUrl } from '@/lib/studio/item-thumb'
import FormattedText from '@/components/studio/FormattedText'

/** The styling + content fields shared by Intro and Exit pages. */
export interface PageHeroData {
  eyebrow?: string
  title?: string
  body?: string
  titleFmt?: TextFormat
  bodyFmt?: TextFormat
  layout?: PageLayout
  background?: string
  logoUrl?: string
  imageUrl?: string
  videoUrl?: string
  align?: 'left' | 'center' | 'right' | 'justify'
  cardW?: number
  cardH?: number
  textShare?: number
}

/** Editor-only handlers for one on-canvas media slot (hero visual / logo). */
export interface PageMediaSlotEditor {
  busy?: boolean
  /** Open the host's hidden file input. */
  onUpload: () => void
  /** Open the host's Library picker; absent when signed out. */
  onLibrary?: () => void
  onRemove: () => void
}

/** Decide readable text colour from a solid background; gradients → dark (light text). */
export function isLightBg(bg: string): boolean {
  const m = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(bg)
  if (!m) return false
  const [r, g, b] = [m[1], m[2], m[3]].map((h) => parseInt(h, 16))
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255 > 0.6
}

/**
 * The Intro (welcome) / Outro (exit) page renderer, shared by the editor
 * preview and the live player so the two always match. Renders one of four
 * layouts in a fixed-aspect card; the caller supplies the primary `button`.
 */
export default function PageHero({
  page,
  fallbackEyebrow,
  titlePlaceholder,
  bodyPlaceholder,
  button,
  accent,
  editable,
  onTitleChange,
  onBodyChange,
  onTitleFmtChange,
  onBodyFmtChange,
  mediaEditor,
}: {
  page: PageHeroData
  fallbackEyebrow?: string
  titlePlaceholder: string
  bodyPlaceholder: string
  button: ReactNode
  /** Demo-level style colour for the eyebrow/logo/play accents (defaults to brand). */
  accent?: string
  /** Editor preview only: render title/body as inline WYSIWYG inputs. */
  editable?: boolean
  onTitleChange?: (value: string) => void
  onBodyChange?: (value: string) => void
  onTitleFmtChange?: (patch: Partial<TextFormat>) => void
  onBodyFmtChange?: (patch: Partial<TextFormat>) => void
  /** Editor preview only: on-canvas upload/library/remove for the hero and logo slots. */
  mediaEditor?: { hero: PageMediaSlotEditor; logo: PageMediaSlotEditor }
}) {
  const { t } = useTranslation()
  const layout: PageLayout = page.layout ?? 'split'
  const bg = page.background || DEFAULT_PAGE_BG
  const light = isLightBg(bg)
  const eyebrow = (page.eyebrow ?? fallbackEyebrow ?? '').trim()
  const title = page.title?.trim() || titlePlaceholder
  const body = page.body?.trim() || bodyPlaceholder
  const centered = layout === 'centered'
  const align = page.align ?? (centered ? 'center' : 'left')
  // Justified paragraphs still stack items from the left edge.
  const items = align === 'center' ? 'items-center' : align === 'right' ? 'items-end' : 'items-start'

  const titleColor = light ? '#14213D' : '#fff'
  const bodyColor = light ? 'rgba(20,33,61,0.72)' : 'rgba(255,255,255,0.74)'
  // Editor-only affordances are double-gated: the player passes neither flag.
  const slots = editable ? mediaEditor : undefined
  // preventDefault too, so picking media doesn't blur an in-progress inline edit.
  const stopEdit = (e: React.SyntheticEvent) => { e.stopPropagation(); e.preventDefault() }

  const logo = slots ? (
    <span className="relative group inline-flex">
      {page.logoUrl ? (
        <button type="button" title={t('studio.replaceMedia')} onMouseDown={stopEdit} onClick={slots.logo.onUpload}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={page.logoUrl} alt="" className="w-11 h-11 rounded-xl object-cover" />
        </button>
      ) : (
        <button
          type="button"
          title={t('studio.pageAddLogo')}
          aria-label={t('studio.pageAddLogo')}
          onMouseDown={stopEdit}
          onClick={slots.logo.onUpload}
          className="w-10 h-10 rounded-xl grid place-items-center text-white text-xl font-bold"
          style={{ background: accent || 'var(--primary)' }}
        >
          +
        </button>
      )}
      <span
        className="absolute top-full left-0 mt-1 z-10 flex gap-0.5 p-0.5 rounded-lg opacity-0 group-hover:opacity-100 transition-opacity"
        style={{ background: 'var(--panel)', border: '1px solid var(--panel-border)', boxShadow: 'var(--sh-md)' }}
      >
        {slots.logo.onLibrary && (
          <button type="button" title={t('studio.chooseFromLibrary')} onMouseDown={stopEdit} onClick={slots.logo.onLibrary} className="w-6 h-6 grid place-items-center rounded-md text-[12px]" style={{ color: 'var(--text)' }}>
            ▤
          </button>
        )}
        {page.logoUrl && (
          <button type="button" title={t('studio.removeMedia')} onMouseDown={stopEdit} onClick={slots.logo.onRemove} className="w-6 h-6 grid place-items-center rounded-md text-[15px] leading-none" style={{ color: '#dc2626' }}>
            ×
          </button>
        )}
      </span>
    </span>
  ) : page.logoUrl ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={page.logoUrl} alt="" className="w-11 h-11 rounded-xl object-cover" />
  ) : (
    <span className="w-10 h-10 rounded-xl" style={{ background: accent || 'var(--primary)' }} />
  )

  const text = (
    <div
      className={`flex flex-col justify-center gap-3.5 py-8 ${items} ${centered ? 'px-12' : 'px-10'}`}
      style={{ background: bg, minHeight: '100%', width: '100%', textAlign: align }}
    >
      {logo}
      {eyebrow && (
        <span className="text-[12px] font-bold uppercase tracking-[0.12em]" style={{ color: accent || 'var(--primary-ink)' }}>
          {eyebrow}
        </span>
      )}
      {editable ? (
        <span className="w-full text-[30px] font-extrabold leading-tight" style={{ color: titleColor }}>
          <FormattedText
            value={page.title ?? ''}
            onChange={(v) => onTitleChange?.(v)}
            fmt={page.titleFmt}
            onFmt={(p) => onTitleFmtChange?.(p)}
            basePx={30}
            showAlign={false}
            placeholder={titlePlaceholder}
            multiline
            className="text-[30px] font-extrabold leading-tight"
          />
        </span>
      ) : (
        <span className="text-[30px] font-extrabold leading-tight" style={{ color: titleColor, ...textFormatStyle(page.titleFmt, 30) }}>{title}</span>
      )}
      {editable ? (
        <span className="w-full text-sm leading-relaxed max-w-md" style={{ color: bodyColor }}>
          <FormattedText
            value={page.body ?? ''}
            onChange={(v) => onBodyChange?.(v)}
            fmt={page.bodyFmt}
            onFmt={(p) => onBodyFmtChange?.(p)}
            basePx={14}
            showAlign={false}
            placeholder={bodyPlaceholder}
            multiline
            className="text-sm leading-relaxed"
          />
        </span>
      ) : (
        <span className="text-sm leading-relaxed max-w-md" style={{ color: bodyColor, ...textFormatStyle(page.bodyFmt, 14) }}>{body}</span>
      )}
      <span className="mt-2">{button}</span>
    </div>
  )

  // Corner-dragged size wins over the default 760×(aspect). Height stays
  // "auto grows with content" unless explicitly dragged, so a long title
  // extends the card instead of clipping.
  const width = `min(${Math.round(page.cardW ?? 760)}px, 92vw)`
  const share = Math.min(0.7, Math.max(0.3, page.textShare ?? (layout === 'stacked' ? 0.58 : 0.48)))

  return (
    <div
      data-page-hero
      className="overflow-hidden"
      style={{
        width,
        // minHeight (not a fixed aspect) lets long text extend the card
        // downward instead of clipping; stacked needs a definite height for its
        // percentage panels. A corner-dragged height always wins.
        ...(page.cardH
          ? { height: `min(${Math.round(page.cardH)}px, 78vh)` }
          : layout === 'stacked'
            ? { height: `min(${Math.round((page.cardW ?? 760) * 0.605)}px, 78vh)` }
            : { minHeight: `min(${Math.round((page.cardW ?? 760) * 0.605)}px, 78vh)` }),
        maxHeight: '78vh',
        borderRadius: 'var(--r-lg)',
        boxShadow: 'var(--sh-lg)',
        border: '1px solid var(--panel-border)',
        background: bg,
      }}
    >
      {centered ? (
        text
      ) : layout === 'stacked' ? (
        <div className="flex flex-col h-full">
          <div className="overflow-hidden" style={{ height: `${share * 100}%` }}>{text}</div>
          <div className="flex-1 min-h-0"><Visual imageUrl={page.imageUrl} videoUrl={page.videoUrl} light={light} accent={accent} heroEditor={slots?.hero} /></div>
        </div>
      ) : (
        <div className={`flex min-h-full ${layout === 'split-right' ? 'flex-row-reverse' : ''}`}>
          <div style={{ width: `${share * 100}%` }}>{text}</div>
          <div className="flex-1 self-stretch"><Visual imageUrl={page.imageUrl} videoUrl={page.videoUrl} light={light} accent={accent} heroEditor={slots?.hero} /></div>
        </div>
      )}
    </div>
  )
}

/** Visual panel: the uploaded hero video or image, or the two-tone play-button
 *  mockup — a contrasting panel colour so split/stacked cards read as two tones.
 *  With `heroEditor` (editor preview only) the slot edits in place: an empty
 *  slot offers upload / Library, a filled one shows a Replace / Library /
 *  Remove pill — the same pattern as the media modal element. */
function Visual({ imageUrl, videoUrl, light, accent, heroEditor }: { imageUrl?: string; videoUrl?: string; light?: boolean; accent?: string; heroEditor?: PageMediaSlotEditor }) {
  const { t } = useTranslation()
  const stop = (e: React.SyntheticEvent) => e.stopPropagation()
  const embed = videoUrl ? videoEmbedUrl(videoUrl) : null
  const hasMedia = !!(videoUrl || imageUrl)

  const media = videoUrl ? (
    embed ? (
      // eslint-disable-next-line jsx-a11y/iframe-has-title
      <iframe src={embed} className="w-full h-full" allow="autoplay; fullscreen; picture-in-picture" />
    ) : (
      <HeroVideo url={videoUrl} accent={accent} />
    )
  ) : imageUrl ? (
    // Fit the whole screen-capture within its region (no crop); gaps reveal the
    // slide's own solid-colour background rather than a grey border.
    // eslint-disable-next-line @next/next/no-img-element
    <img src={imageUrl} alt={t('studio.pageImage')} className="w-full h-full object-contain" />
  ) : (
    <div className="grid place-items-center w-full h-full" style={{ background: light ? 'rgba(20,33,61,0.10)' : '#DFE3EB' }}>
      {/* The decorative play mock makes way for the editor's upload affordance. */}
      {!heroEditor && (
        <span className="w-16 h-16 rounded-full grid place-items-center" style={{ background: '#fff', boxShadow: 'var(--sh-lg)', color: accent || 'var(--primary)' }}>
          <svg width="26" height="26" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z" /></svg>
        </span>
      )}
    </div>
  )

  if (!heroEditor) return media

  return (
    <div className="relative w-full h-full">
      {media}
      {!hasMedia && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 p-4">
          <button
            type="button"
            onMouseDown={stop}
            onClick={heroEditor.busy ? undefined : heroEditor.onUpload}
            className="rounded-xl flex flex-col items-center gap-2 px-6 py-4 text-center"
            style={{ background: '#fff', border: '1px solid var(--border)', boxShadow: 'var(--sh-sm)' }}
          >
            <span style={{ color: 'var(--primary-ink)' }}>
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 16V4M7 9l5-5 5 5M5 20h14" /></svg>
            </span>
            <span className="text-[13px] font-semibold" style={{ color: 'var(--text)' }}>{heroEditor.busy ? t('studio.uploadingStep') : t('studio.uploadManually')}</span>
          </button>
          {heroEditor.onLibrary && (
            <button type="button" onMouseDown={stop} onClick={heroEditor.onLibrary} className="text-[12px] font-semibold" style={{ color: 'var(--primary-ink)' }}>
              ▤ {t('studio.chooseFromLibrary')}
            </button>
          )}
        </div>
      )}
      {hasMedia && (
        <div
          className="absolute top-2 left-1/2 -translate-x-1/2 z-10 flex items-center gap-2 px-2.5 py-1.5 rounded-full"
          style={{ background: 'var(--panel)', border: '1px solid var(--panel-border)', boxShadow: 'var(--sh-md)' }}
          onMouseDown={stop}
        >
          <button type="button" onClick={heroEditor.busy ? undefined : heroEditor.onUpload} className="text-[10.5px] font-semibold whitespace-nowrap" style={{ color: 'var(--primary-ink)' }}>
            {heroEditor.busy ? t('studio.uploadingStep') : t('studio.replaceMedia')}
          </button>
          {heroEditor.onLibrary && (
            <button type="button" onClick={heroEditor.onLibrary} className="text-[10.5px] font-semibold whitespace-nowrap" style={{ color: 'var(--primary-ink)' }}>
              ▤ {t('studio.chooseFromLibrary')}
            </button>
          )}
          <button type="button" onClick={heroEditor.onRemove} className="text-[10.5px] font-semibold whitespace-nowrap" style={{ color: '#dc2626' }}>
            {t('studio.removeMedia')}
          </button>
        </div>
      )}
    </div>
  )
}

/** Hero video with its own minimal chrome: a center play overlay while paused
 *  (matching the empty slot's play mockup) and a small in-video play/pause +
 *  mute pill. The native control bar would hang at the bottom of the
 *  letterboxed element box, detached from the footage. */
function HeroVideo({ url, accent }: { url: string; accent?: string }) {
  const { t } = useTranslation()
  const ref = useRef<HTMLVideoElement>(null)
  const [playing, setPlaying] = useState(false)
  const [muted, setMuted] = useState(false)
  const stop = (e: React.SyntheticEvent) => e.stopPropagation()

  const togglePlay = () => {
    const v = ref.current
    if (!v) return
    if (v.paused) v.play().catch(() => {})
    else v.pause()
  }
  // Set the element property directly — React doesn't reliably re-apply the
  // muted attribute on updates; the state only drives the icon.
  const toggleMute = () => {
    const v = ref.current
    if (!v) return
    v.muted = !v.muted
    setMuted(v.muted)
  }

  return (
    <span className="relative block w-full h-full">
      {/* eslint-disable-next-line jsx-a11y/media-has-caption */}
      <video
        ref={ref}
        src={url}
        playsInline
        muted={muted}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => setPlaying(false)}
        onMouseDown={stop}
        onClick={togglePlay}
        className="w-full h-full object-contain cursor-pointer"
        aria-label={t('studio.pageVideo')}
      />
      {!playing && (
        <span className="absolute inset-0 grid place-items-center pointer-events-none">
          <button
            type="button"
            aria-label={t('studio.vmPlay')}
            title={t('studio.vmPlay')}
            onMouseDown={stop}
            onClick={togglePlay}
            className="w-16 h-16 rounded-full grid place-items-center pointer-events-auto"
            style={{ background: '#fff', boxShadow: 'var(--sh-lg)', color: accent || 'var(--primary)' }}
          >
            <svg width="26" height="26" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z" /></svg>
          </button>
        </span>
      )}
      <span
        className="absolute bottom-2 left-2 z-10 flex items-center gap-0.5 px-1.5 py-1 rounded-full"
        style={{ background: 'rgba(6,10,18,0.6)', color: '#fff' }}
        onMouseDown={stop}
      >
        <button
          type="button"
          aria-label={playing ? t('studio.vmPause') : t('studio.vmPlay')}
          title={playing ? t('studio.vmPause') : t('studio.vmPlay')}
          onClick={togglePlay}
          className="w-6 h-6 grid place-items-center rounded-full"
        >
          {playing ? (
            <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor"><path d="M6 4h4v16H6zM14 4h4v16h-4z" /></svg>
          ) : (
            <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z" /></svg>
          )}
        </button>
        <button
          type="button"
          aria-label={muted ? t('studio.unmuteVideo') : t('studio.muteVideo')}
          title={muted ? t('studio.unmuteVideo') : t('studio.muteVideo')}
          onClick={toggleMute}
          className="w-6 h-6 grid place-items-center rounded-full"
        >
          {muted ? (
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M11 5 6 9H2v6h4l5 4z" fill="currentColor" /><line x1="22" y1="9" x2="16" y2="15" /><line x1="16" y1="9" x2="22" y2="15" /></svg>
          ) : (
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M11 5 6 9H2v6h4l5 4z" fill="currentColor" /><path d="M15.5 8.5a5 5 0 0 1 0 7" /></svg>
          )}
        </button>
      </span>
    </span>
  )
}
