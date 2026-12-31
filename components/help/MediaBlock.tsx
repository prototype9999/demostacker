'use client'

import { useTranslation } from 'react-i18next'
import type { HelpBlock } from '@/lib/help/types'

type Media = Extract<HelpBlock, { type: 'media' }>

/**
 * Article media slot. Local assets that were missing at build time render as a
 * self-documenting placeholder card: drop the file at public/<src> and rebuild
 * (npm run build:help) to fill the slot — no article edit needed.
 */
export default function MediaBlock({ block }: { block: Media }) {
  const { t } = useTranslation()

  if (!block.exists) {
    return (
      <figure style={{ margin: '20px 0' }}>
        <div
          style={{
            aspectRatio: '16 / 9',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 10,
            border: '1.5px dashed var(--border)',
            borderRadius: 'var(--r-lg)',
            background: 'var(--surface)',
            color: 'var(--text-dim)',
            padding: 20,
            textAlign: 'center',
          }}
        >
          {block.kind === 'image' ? (
            <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
              <rect x="3" y="3" width="18" height="18" rx="2" ry="2" />
              <circle cx="8.5" cy="8.5" r="1.5" />
              <polyline points="21 15 16 10 5 21" />
            </svg>
          ) : (
            <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
              <polygon points="23 7 16 12 23 17 23 7" />
              <rect x="1" y="5" width="15" height="14" rx="2" ry="2" />
            </svg>
          )}
          <div style={{ fontSize: 13.5, fontWeight: 700, color: 'var(--text-muted)' }}>
            {block.kind === 'image' ? t('help.media.placeholderImage') : t('help.media.placeholderVideo')}
          </div>
          {block.caption && <div style={{ fontSize: 12.5, color: 'var(--text-dim)', maxWidth: 420 }}>{block.caption}</div>}
          <code className="mono" style={{ fontSize: 11, color: 'var(--text-dim)' }}>
            {t('help.media.placeholderBody', { path: `public${block.src}` })}
          </code>
        </div>
      </figure>
    )
  }

  return (
    <figure style={{ margin: '20px 0' }}>
      <div style={{ border: '1px solid var(--border)', borderRadius: 'var(--r-lg)', overflow: 'hidden', background: 'var(--surface)' }}>
        {block.kind === 'image' && (
          // Static export serves assets as-is (images.unoptimized), so a plain img is the right tool.
          // eslint-disable-next-line @next/next/no-img-element
          <img src={block.src} alt={block.caption} loading="lazy" style={{ display: 'block', width: '100%', height: 'auto' }} />
        )}
        {block.kind === 'video' && (
          // Local walkthrough clips; native controls keep the docs dependency-free.
          <video src={block.src} poster={block.poster} controls playsInline preload="metadata" style={{ display: 'block', width: '100%', aspectRatio: '16 / 9', background: '#000' }} />
        )}
        {block.kind === 'embed' && (
          <iframe
            src={block.src}
            title={block.caption}
            allow="fullscreen; autoplay; encrypted-media"
            style={{ display: 'block', width: '100%', aspectRatio: '16 / 9', border: 'none', background: '#000' }}
          />
        )}
      </div>
      {block.caption && (
        <figcaption style={{ fontSize: 12.5, color: 'var(--text-dim)', marginTop: 8, textAlign: 'center' }}>{block.caption}</figcaption>
      )}
    </figure>
  )
}
