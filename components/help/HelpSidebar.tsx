'use client'

import { useTranslation } from 'react-i18next'
import { ARTICLES, GITHUB_REPO_URL, HELP_VERSION, SECTIONS, sectionLabelKey } from '@/lib/help/content'

export const SEARCH_INPUT_ID = 'help-search-input'

interface Props {
  activeSlug: string
  query: string
  onQueryChange: (q: string) => void
  onQueryKeyDown: (e: React.KeyboardEvent<HTMLInputElement>) => void
  onSelect: (slug: string) => void
  open: boolean
}

export default function HelpSidebar({ activeSlug, query, onQueryChange, onQueryKeyDown, onSelect, open }: Props) {
  const { t } = useTranslation()

  return (
    <nav className={`help-sidebar${open ? ' open' : ''}`} aria-label={t('help.breadcrumbRoot')}>
      {/* Search — the global "/" shortcut focuses this input */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 8,
          border: '1.5px solid var(--border)',
          borderRadius: 'var(--r-md)',
          background: 'var(--input-bg)',
          padding: '0 10px',
          marginBottom: 14,
          flexShrink: 0,
        }}
      >
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ color: 'var(--text-dim)', flexShrink: 0 }}>
          <circle cx="11" cy="11" r="8" />
          <line x1="21" y1="21" x2="16.65" y2="16.65" />
        </svg>
        <input
          id={SEARCH_INPUT_ID}
          type="text"
          value={query}
          onChange={(e) => onQueryChange(e.target.value)}
          onKeyDown={onQueryKeyDown}
          placeholder={t('help.searchPlaceholder')}
          aria-label={t('help.searchPlaceholder')}
          autoComplete="off"
          style={{ flex: 1, minWidth: 0, border: 'none', background: 'none', outline: 'none', fontSize: 13.5, color: 'var(--text)', padding: '9px 0' }}
        />
        <kbd
          className="mono"
          aria-hidden
          style={{
            fontSize: 10.5,
            color: 'var(--text-dim)',
            border: '1px solid var(--border)',
            background: 'var(--surface)',
            borderRadius: 5,
            padding: '1px 6px',
            flexShrink: 0,
          }}
        >
          /
        </kbd>
      </div>

      {/* Grouped article nav */}
      <div style={{ flex: 1 }}>
        {SECTIONS.map((sectionKey) => {
          const items = ARTICLES.filter((a) => a.sectionKey === sectionKey)
          if (items.length === 0) return null
          return (
            <div key={sectionKey} style={{ marginBottom: 18 }}>
              <div
                style={{
                  fontSize: 10.5,
                  fontWeight: 800,
                  letterSpacing: '0.07em',
                  textTransform: 'uppercase',
                  color: 'var(--text-dim)',
                  padding: '0 10px',
                  marginBottom: 6,
                }}
              >
                {t(sectionLabelKey(sectionKey))}
              </div>
              {items.map((a) => (
                <button
                  key={a.slug}
                  type="button"
                  className={`help-nav-item${a.slug === activeSlug ? ' on' : ''}`}
                  aria-current={a.slug === activeSlug ? 'page' : undefined}
                  onClick={() => onSelect(a.slug)}
                >
                  {a.title}
                </button>
              ))}
            </div>
          )
        })}
      </div>

      {/* Version footer — docs are versioned with the app release */}
      <div
        style={{
          borderTop: '1px solid var(--border)',
          paddingTop: 10,
          marginTop: 8,
          display: 'flex',
          alignItems: 'center',
          gap: 8,
          flexShrink: 0,
          padding: '10px 10px 2px',
          flexWrap: 'wrap',
        }}
      >
        <span className="mono" style={{ fontSize: 11, fontWeight: 600, color: 'var(--text-muted)' }}>v{HELP_VERSION}</span>
        <span style={{ fontSize: 11, color: 'var(--text-dim)' }}>{t('help.footer.synced')}</span>
        <a
          href={GITHUB_REPO_URL}
          target="_blank"
          rel="noopener noreferrer"
          style={{ fontSize: 11, fontWeight: 700, color: 'var(--primary-ink)', textDecoration: 'none', marginLeft: 'auto' }}
        >
          GitHub ↗
        </a>
      </div>
    </nav>
  )
}
