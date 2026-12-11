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
      <header className="pp-head">
        <div className="card-eyebrow">{t('whatsNew.eyebrow')}</div>
        <h1>{t('whatsNew.title')}</h1>
        <p>{t('whatsNew.lead')}</p>
      </header>

      {RELEASES.map((release, i) => (
        <article key={release.version} className="card pp-release" id={`v${release.version}`}>
          <div className="pp-release-meta">
            <span className="pp-release-ver">{release.version}</span>
            <span className="pp-release-date">{fmtDate(release.date, lang)}</span>
            {i === 0 && <span className="pp-release-latest">{t('whatsNew.latest')}</span>}
          </div>
          <div>
            {release.headline && <h2 lang="en">{release.headline}</h2>}
            <ul lang="en">
              {release.items.map((item) => (
                <li key={item.title}>
                  <b>{item.title}</b>
                  <span>{item.description}</span>
                </li>
              ))}
            </ul>
          </div>
        </article>
      ))}
    </>
  )
}
