'use client'

import type { Inline, HelpBlock } from '@/lib/help/types'
import NoteCard from './NoteCard'
import StepsBlock from './StepsBlock'
import MediaBlock from './MediaBlock'

const ARTICLE_LINK = /^\/help\/?\?article=([a-z0-9-]+)$/

/**
 * Renders the typed inline runs (plain / bold / code / link). Links that point
 * at another article (/help/?article=slug) navigate client-side through
 * onNavigate instead of a full page load.
 */
export function InlineText({ inlines, onNavigate }: { inlines: Inline[]; onNavigate: (slug: string) => void }) {
  return (
    <>
      {inlines.map((run, i) => {
        if (run.k === 'b') return <strong key={i} style={{ fontWeight: 700, color: 'var(--text)' }}>{run.text}</strong>
        if (run.k === 'i') return <em key={i}>{run.text}</em>
        if (run.k === 'c')
          return (
            <code
              key={i}
              className="mono"
              style={{
                fontSize: '0.86em',
                background: 'var(--surface)',
                border: '1px solid var(--border)',
                borderRadius: 6,
                padding: '1px 6px',
                whiteSpace: 'nowrap',
              }}
            >
              {run.text}
            </code>
          )
        if (run.k === 'a') {
          const article = run.href.match(ARTICLE_LINK)
          if (article) {
            return (
              <a
                key={i}
                href={run.href}
                onClick={(e) => {
                  e.preventDefault()
                  onNavigate(article[1])
                }}
              >
                {run.text}
              </a>
            )
          }
          const external = /^https?:\/\//.test(run.href)
          return (
            <a key={i} href={run.href} {...(external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}>
              {run.text}
            </a>
          )
        }
        return <span key={i}>{run.text}</span>
      })}
    </>
  )
}

export function BlockRenderer({ block, onNavigate }: { block: HelpBlock; onNavigate: (slug: string) => void }) {
  switch (block.type) {
    case 'h2':
      return (
        <h2
          id={block.id}
          style={{ fontSize: 20, fontWeight: 800, letterSpacing: '-0.01em', margin: '34px 0 12px', scrollMarginTop: 64 }}
        >
          {block.text}
        </h2>
      )
    case 'p':
      return (
        <p style={{ fontSize: 15, lineHeight: 1.7, color: 'var(--text-muted)', margin: '14px 0' }}>
          <InlineText inlines={block.inlines} onNavigate={onNavigate} />
        </p>
      )
    case 'list':
      return (
        <ul style={{ listStyle: 'none', margin: '14px 0', padding: 0, display: 'flex', flexDirection: 'column', gap: 9 }}>
          {block.items.map((item, i) => (
            <li key={i} style={{ display: 'flex', gap: 11 }}>
              <span aria-hidden style={{ flexShrink: 0, width: 6, height: 6, marginTop: 8, borderRadius: 999, background: 'var(--primary)' }} />
              <span style={{ fontSize: 14.5, lineHeight: 1.6, color: 'var(--text-muted)' }}>
                <InlineText inlines={item} onNavigate={onNavigate} />
              </span>
            </li>
          ))}
        </ul>
      )
    case 'note':
      return (
        <NoteCard tone={block.tone}>
          <InlineText inlines={block.inlines} onNavigate={onNavigate} />
        </NoteCard>
      )
    case 'steps':
      return <StepsBlock steps={block.steps} onNavigate={onNavigate} />
    case 'media':
      return <MediaBlock block={block} />
  }
}
