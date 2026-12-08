'use client'

import { useTranslation } from 'react-i18next'
import { RELEASES } from '@/lib/changelog'

// Public release notes. Chrome is translated; release content (lib/changelog.ts)
// is English-only by design.
function fmtDate(iso: string, lang: string): string {
  const d = new Date(iso + 'T00:00:00')
  if (Number.isNaN(d.getTime())) return iso
  return d.toLocaleDateString(lang, { day: 'numeric', month: 'short', year: 'numeric' })
}

export default function WhatsNewPage() {
  const { t, i18n } = useTranslation()
  const lang = i18n.language || 'en'

  return (
    <>
      <section className="mkt-page-hero" style={{ paddingBottom: 24 }}>
        <div className="mkt-hero-bg" />
        <div className="mkt-wrap" style={{ position: 'relative' }}>
          <span className="mkt-eyebrow mkt-rise">{t('marketing.whatsNew.eyebrow')}</span>
          <h1 className="mkt-h1 mkt-rise mkt-rise-1">{t('marketing.whatsNew.title')}</h1>
          <p className="mkt-lead mkt-rise mkt-rise-2">{t('marketing.whatsNew.lead')}</p>
        </div>
      </section>

      <section className="mkt-wrap" style={{ maxWidth: 960 }}>
        {RELEASES.map((release, i) => (
          <article key={release.version} className="mkt-release" id={`v${release.version}`}>
            <div className="mkt-release-meta">
              <span className="mkt-release-ver">{release.version}</span>
              <span className="mkt-release-date">{fmtDate(release.date, lang)}</span>
              {i === 0 && <span className="mkt-release-latest">{t('marketing.whatsNew.latest')}</span>}
            </div>
            <div>
              {release.headline && <h2 lang="en">{release.headline}</h2>}
              <ul lang="en">
                {release.items.map((item) => (
                  <li key={item.title}>
                    <div>
                      <b>{item.title}</b>
                      <span>{item.description}</span>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          </article>
        ))}
      </section>
    </>
  )
}
