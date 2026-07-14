'use client'

import { useTranslation } from 'react-i18next'
import type { HelpSearchResult } from '@/lib/help/search'
import { sectionLabelKey } from '@/lib/help/content'

interface Props {
  query: string
  results: HelpSearchResult[]
  /** Index highlighted by ArrowUp/ArrowDown in the search input. */
  selectedIndex: number
  onSelect: (slug: string) => void
}

export default function HelpSearchResults({ query, results, selectedIndex, onSelect }: Props) {
  const { t } = useTranslation()

  return (
    <div className="help-article" role="listbox" aria-label={t('help.searchPlaceholder')}>
      <div style={{ fontSize: 13, color: 'var(--text-dim)', margin: '6px 0 14px' }}>
        {results.length > 0
          ? t('help.search.results', { count: results.length })
          : null}
      </div>

      {results.length === 0 && (
        <div style={{ textAlign: 'center', padding: '56px 20px', color: 'var(--text-muted)' }}>
          <div style={{ fontSize: 16, fontWeight: 700, marginBottom: 6 }}>
            {t('help.search.noResults', { query })}
          </div>
          <div style={{ fontSize: 13.5, color: 'var(--text-dim)' }}>{t('help.search.noResultsHint')}</div>
        </div>
      )}

      <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
        {results.map((r, i) => (
          <button
            key={r.article.slug}
            type="button"
            role="option"
            aria-selected={i === selectedIndex}
            className={`help-result-row${i === selectedIndex ? ' on' : ''}`}
            onClick={() => onSelect(r.article.slug)}
          >
            <div style={{ display: 'flex', alignItems: 'baseline', gap: 9, flexWrap: 'wrap' }}>
              <span style={{ fontSize: 14.5, fontWeight: 700, color: 'var(--text)' }}>{r.article.title}</span>
              <span style={{ fontSize: 11, fontWeight: 700, letterSpacing: '0.04em', textTransform: 'uppercase', color: 'var(--text-dim)' }}>
                {t(sectionLabelKey(r.article.sectionKey))}
              </span>
            </div>
            <div style={{ fontSize: 13, lineHeight: 1.55, color: 'var(--text-muted)', marginTop: 3 }}>
              {r.snippet.pre}
              <mark style={{ background: 'var(--primary-soft)', color: 'var(--primary-ink)', borderRadius: 3, padding: '0 1px' }}>
                {r.snippet.match}
              </mark>
              {r.snippet.post}
            </div>
          </button>
        ))}
      </div>
    </div>
  )
}
