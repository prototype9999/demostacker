'use client'

import { useTranslation } from 'react-i18next'
import type { HelpArticle } from '@/lib/help/types'
import { GITHUB_DOC_BASE, HELP_VERSION, prevNext, sectionLabelKey } from '@/lib/help/content'
import { BlockRenderer } from './HelpBlocks'

function formatDate(iso: string, locale: string): string {
  const d = new Date(iso + 'T00:00:00')
  if (Number.isNaN(d.getTime())) return iso
  return d.toLocaleDateString(locale, { day: 'numeric', month: 'short', year: 'numeric' })
}

export default function HelpArticleView({
  article,
  notFound,
  onNavigate,
}: {
  article: HelpArticle
  /** True when the requested ?article= slug didn't exist. */
  notFound: boolean
  onNavigate: (slug: string) => void
}) {
  const { t, i18n } = useTranslation()
  const { prev, next } = prevNext(article.slug)

  return (
    <article className="help-article">
      {notFound && (
        <div
          role="status"
          style={{
            fontSize: 13,
            color: 'var(--help-warn-ink)',
            background: 'var(--help-warn-soft)',
            border: '1px solid var(--help-warn-border)',
            borderRadius: 'var(--r-md)',
            padding: '9px 14px',
            marginBottom: 18,
          }}
        >
          {t('help.notFound')}
        </div>
      )}

      {/* Breadcrumbs */}
      <div style={{ fontSize: 12.5, color: 'var(--text-dim)', display: 'flex', alignItems: 'center', gap: 7, flexWrap: 'wrap' }}>
        <span>{t('help.breadcrumbRoot')}</span>
        <span aria-hidden>›</span>
        <span>{t(sectionLabelKey(article.sectionKey))}</span>
        <span aria-hidden>›</span>
        <span style={{ color: 'var(--text-muted)', fontWeight: 600 }}>{article.title}</span>
      </div>

      <h1 style={{ fontSize: 30, fontWeight: 800, letterSpacing: '-0.02em', margin: '10px 0 0' }}>{article.title}</h1>

      {/* Meta row: updated · version · edit on GitHub */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 8,
          flexWrap: 'wrap',
          fontSize: 12.5,
          color: 'var(--text-dim)',
          margin: '10px 0 6px',
          paddingBottom: 14,
          borderBottom: '1px solid var(--border)',
        }}
      >
        <span>{t('help.updated', { date: formatDate(article.updated, i18n.language) })}</span>
        {Date.now() - new Date(article.updated).getTime() < 60 * 86400000 && (
          <span
            style={{
              background: 'var(--green-soft)',
              color: 'var(--green)',
              borderRadius: 'var(--r-pill)',
              padding: '1px 8px',
              fontWeight: 700,
            }}
          >
            {t('help.newBadge')}
          </span>
        )}
        <span aria-hidden>·</span>
        <span className="mono">v{HELP_VERSION}</span>
        <span aria-hidden>·</span>
        <a
          href={GITHUB_DOC_BASE + article.file}
          target="_blank"
          rel="noopener noreferrer"
          style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontWeight: 700 }}
        >
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
            <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" />
          </svg>
          {t('help.editOnGitHub')}
        </a>
      </div>

      {article.blocks.map((block, i) => (
        <BlockRenderer key={i} block={block} onNavigate={onNavigate} />
      ))}

      {/* Previous / Next pagination */}
      {(prev || next) && (
        <div style={{ display: 'flex', gap: 14, marginTop: 44 }}>
          {prev ? (
            <button type="button" className="help-pager-card" onClick={() => onNavigate(prev.slug)}>
              <div style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '0.07em', textTransform: 'uppercase', color: 'var(--text-dim)', marginBottom: 4 }}>
                ← {t('help.previous')}
              </div>
              <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--primary-ink)' }}>{prev.title}</div>
            </button>
          ) : (
            <span style={{ flex: 1 }} />
          )}
          {next ? (
            <button type="button" className="help-pager-card" onClick={() => onNavigate(next.slug)} style={{ textAlign: 'right' }}>
              <div style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '0.07em', textTransform: 'uppercase', color: 'var(--text-dim)', marginBottom: 4 }}>
                {t('help.next')} →
              </div>
              <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--primary-ink)' }}>{next.title}</div>
            </button>
          ) : (
            <span style={{ flex: 1 }} />
          )}
        </div>
      )}
    </article>
  )
}
