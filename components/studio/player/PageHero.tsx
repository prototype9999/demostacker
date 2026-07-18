'use client'

import { useTranslation } from 'react-i18next'
import type { ReactNode } from 'react'
import type { PageLayout } from '@/lib/studio/types'
import { DEFAULT_PAGE_BG } from '@/lib/studio/types'
import EditableText from '@/components/studio/EditableText'

/** The styling + content fields shared by Intro and Exit pages. */
export interface PageHeroData {
  eyebrow?: string
  title?: string
  body?: string
  layout?: PageLayout
  background?: string
  logoUrl?: string
  imageUrl?: string
  align?: 'left' | 'center' | 'right' | 'justify'
  cardW?: number
  cardH?: number
  textShare?: number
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
}) {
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

  const text = (
    <div
      className={`flex flex-col justify-center gap-3.5 py-8 ${items} ${centered ? 'px-12' : 'px-10'}`}
      style={{ background: bg, minHeight: '100%', width: '100%', textAlign: align }}
    >
      {page.logoUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={page.logoUrl} alt="" className="w-11 h-11 rounded-xl object-cover" />
      ) : (
        <span className="w-10 h-10 rounded-xl" style={{ background: accent || 'var(--primary)' }} />
      )}
      {eyebrow && (
        <span className="text-[12px] font-bold uppercase tracking-[0.12em]" style={{ color: accent || 'var(--primary-ink)' }}>
          {eyebrow}
        </span>
      )}
      {editable ? (
        <span className="w-full text-[30px] font-extrabold leading-tight" style={{ color: titleColor }}>
          <EditableText value={page.title ?? ''} onChange={(v) => onTitleChange?.(v)} placeholder={titlePlaceholder} multiline className="text-[30px] font-extrabold leading-tight" />
        </span>
      ) : (
        <span className="text-[30px] font-extrabold leading-tight" style={{ color: titleColor }}>{title}</span>
      )}
      {editable ? (
        <span className="w-full text-sm leading-relaxed max-w-md" style={{ color: bodyColor }}>
          <EditableText value={page.body ?? ''} onChange={(v) => onBodyChange?.(v)} placeholder={bodyPlaceholder} multiline className="text-sm leading-relaxed" />
        </span>
      ) : (
        <span className="text-sm leading-relaxed max-w-md" style={{ color: bodyColor }}>{body}</span>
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
          <div className="flex-1 min-h-0"><Visual imageUrl={page.imageUrl} light={light} accent={accent} /></div>
        </div>
      ) : (
        <div className={`flex min-h-full ${layout === 'split-right' ? 'flex-row-reverse' : ''}`}>
          <div style={{ width: `${share * 100}%` }}>{text}</div>
          <div className="flex-1 self-stretch"><Visual imageUrl={page.imageUrl} light={light} accent={accent} /></div>
        </div>
      )}
    </div>
  )
}

/** Visual panel: the uploaded hero image, or the two-tone play-button mockup —
 *  a contrasting panel colour so split/stacked cards read as two tones. */
function Visual({ imageUrl, light, accent }: { imageUrl?: string; light?: boolean; accent?: string }) {
  const { t } = useTranslation()
  if (imageUrl) {
    // Fit the whole screen-capture within its region (no crop); gaps reveal the
    // slide's own solid-colour background rather than a grey border.
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={imageUrl} alt={t('studio.pageImage')} className="w-full h-full object-contain" />
  }
  return (
    <div className="grid place-items-center w-full h-full" style={{ background: light ? 'rgba(20,33,61,0.10)' : '#DFE3EB' }}>
      <span className="w-16 h-16 rounded-full grid place-items-center" style={{ background: '#fff', boxShadow: 'var(--sh-lg)', color: accent || 'var(--primary)' }}>
        <svg width="26" height="26" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z" /></svg>
      </span>
    </div>
  )
}
