'use client'

import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { HelpArticle } from '@/lib/help/types'

/**
 * "On this page" rail: anchors to the article's h2 headings with a scrollspy
 * (IntersectionObserver) highlighting the section currently in view.
 */
export default function HelpToc({ article }: { article: HelpArticle }) {
  const { t } = useTranslation()
  const headings = article.blocks.filter((b) => b.type === 'h2') as { text: string; id: string }[]
  const [activeId, setActiveId] = useState<string | null>(null)

  useEffect(() => {
    setActiveId(null)
    if (headings.length < 2) return
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries.filter((e) => e.isIntersecting)
        if (visible.length > 0) setActiveId(visible[0].target.id)
      },
      // Treat the upper third of the viewport as "current".
      { rootMargin: '-56px 0px -66% 0px' },
    )
    for (const h of headings) {
      const el = document.getElementById(h.id)
      if (el) observer.observe(el)
    }
    return () => observer.disconnect()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [article.slug])

  if (headings.length < 2) return <aside className="help-toc" aria-hidden />

  return (
    <aside className="help-toc">
      <div
        style={{
          fontSize: 10.5,
          fontWeight: 800,
          letterSpacing: '0.07em',
          textTransform: 'uppercase',
          color: 'var(--text-dim)',
          padding: '0 10px',
          marginBottom: 8,
        }}
      >
        {t('help.onThisPage')}
      </div>
      {headings.map((h) => (
        <button
          key={h.id}
          type="button"
          className={`help-toc-link${activeId === h.id ? ' on' : ''}`}
          onClick={() => document.getElementById(h.id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
        >
          {h.text}
        </button>
      ))}
    </aside>
  )
}
