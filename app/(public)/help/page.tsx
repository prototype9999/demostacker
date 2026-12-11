'use client'

import { Suspense, useCallback, useEffect, useMemo, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import HelpHeader from '@/components/help/HelpHeader'
import HelpSidebar, { SEARCH_INPUT_ID } from '@/components/help/HelpSidebar'
import HelpArticleView from '@/components/help/HelpArticleView'
import HelpSearchResults from '@/components/help/HelpSearchResults'
import HelpToc from '@/components/help/HelpToc'
import { ARTICLES, getArticle } from '@/lib/help/content'
import { searchArticles } from '@/lib/help/search'

const LAST_ARTICLE_KEY = 'demostacker_help_last_article'

// useSearchParams requires a Suspense boundary under the static export.
export default function HelpPage() {
  return (
    <Suspense fallback={null}>
      <HelpShell />
    </Suspense>
  )
}

function HelpShell() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const urlSlug = searchParams.get('article')

  const [query, setQuery] = useState('')
  const [selectedIndex, setSelectedIndex] = useState(0)
  const [navOpen, setNavOpen] = useState(false)
  const [notFound, setNotFound] = useState(false)

  const article = useMemo(() => {
    if (urlSlug) return getArticle(urlSlug) ?? ARTICLES[0]
    return ARTICLES[0]
  }, [urlSlug])

  const navigate = useCallback(
    (slug: string) => {
      setQuery('')
      setNotFound(false)
      setNavOpen(false)
      router.push(`/help/?article=${slug}`)
    },
    [router],
  )

  // Restore the last-read article when arriving without a deep link.
  useEffect(() => {
    if (urlSlug) return
    const saved = localStorage.getItem(LAST_ARTICLE_KEY)
    if (saved && saved !== ARTICLES[0].slug && getArticle(saved)) {
      router.replace(`/help/?article=${saved}`)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Unknown deep link: keep the overview on screen, say so, fix the URL.
  useEffect(() => {
    if (urlSlug && !getArticle(urlSlug)) {
      setNotFound(true)
      router.replace(`/help/?article=${ARTICLES[0].slug}`)
    }
  }, [urlSlug, router])

  // Remember reading position across visits; keep the tab title in sync.
  useEffect(() => {
    try {
      localStorage.setItem(LAST_ARTICLE_KEY, article.slug)
    } catch {
      /* private mode */
    }
    document.title = `${article.title} — DemoStacker Docs`
  }, [article])

  // Global "/" focuses the docs search (unless already typing somewhere).
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null
      const typing = el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable)
      if (e.key === '/' && !typing) {
        e.preventDefault()
        document.getElementById(SEARCH_INPUT_ID)?.focus()
      }
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [])

  const searching = query.trim().length > 0
  const results = useMemo(() => (searching ? searchArticles(query) : []), [searching, query])

  const onQueryChange = useCallback((q: string) => {
    setQuery(q)
    setSelectedIndex(0)
  }, [])

  // ArrowUp/Down walk the result list, Enter opens, Escape clears.
  const onQueryKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLInputElement>) => {
      if (!searching) return
      if (e.key === 'ArrowDown') {
        e.preventDefault()
        setSelectedIndex((i) => Math.min(i + 1, results.length - 1))
      } else if (e.key === 'ArrowUp') {
        e.preventDefault()
        setSelectedIndex((i) => Math.max(i - 1, 0))
      } else if (e.key === 'Enter' && results[selectedIndex]) {
        e.preventDefault()
        navigate(results[selectedIndex].article.slug)
      } else if (e.key === 'Escape') {
        setQuery('')
        ;(e.target as HTMLInputElement).blur()
      }
    },
    [searching, results, selectedIndex, navigate],
  )

  return (
    <div className="cs-app help-app">
      <HelpHeader onToggleNav={() => setNavOpen((v) => !v)} />
      <div className="help-body">
        <HelpSidebar
          activeSlug={article.slug}
          query={query}
          onQueryChange={onQueryChange}
          onQueryKeyDown={onQueryKeyDown}
          onSelect={navigate}
          open={navOpen}
        />
        {navOpen && <div className="help-scrim" onClick={() => setNavOpen(false)} aria-hidden />}
        <main className="help-main">
          {searching ? (
            <HelpSearchResults query={query} results={results} selectedIndex={selectedIndex} onSelect={navigate} />
          ) : (
            <HelpArticleView article={article} notFound={notFound} onNavigate={navigate} />
          )}
        </main>
        {!searching && <HelpToc key={article.slug} article={article} />}
      </div>
    </div>
  )
}
