'use client'

import { useTranslation } from 'react-i18next'
import { RELEASES } from '@/lib/changelog'

// Public release-notes page. Content comes from lib/changelog.ts (English-only,
// version-controlled); only the chrome here is localized.
export default function WhatsNewPage() {
  const { t, i18n } = useTranslation()

  const fmtDate = (iso: string) => {
    const d = new Date(iso + 'T00:00:00')
    if (Number.isNaN(d.getTime())) return iso
    return d.toLocaleDateString(i18n.language || undefined, { day: 'numeric', month: 'short', year: 'numeric' })
  }

  return (
    <div className="cs-app" style={{ minHeight: '100%', background: 'var(--bg)', overflow: 'auto' }}>
      <div className="page rise" style={{ maxWidth: 820 }}>
        <div className="page-head" style={{ marginBottom: 18 }}>
          <div>
            <h1>{t('whatsNew.title')}</h1>
            <p>{t('whatsNew.subtitle')}</p>
          </div>
        </div>

        <div className="card-eyebrow" style={{ marginBottom: 14 }}>{t('whatsNew.releaseNotes')}</div>

        {RELEASES.map((release, i) => (
          <div className="card" key={release.version}>
            <div className="card-head" style={{ alignItems: 'center', justifyContent: 'space-between' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                <span className="count-pill" style={{ fontFamily: "'JetBrains Mono', monospace" }}>{release.version}</span>
                {i === 0 && (
                  <span
                    style={{
                      fontSize: 11,
                      fontWeight: 800,
                      letterSpacing: '0.04em',
                      textTransform: 'uppercase',
                      color: 'var(--green)',
                      background: 'var(--green-soft)',
                      padding: '3px 9px',
                      borderRadius: 999,
                    }}
                  >
                    {t('whatsNew.latest')}
                  </span>
                )}
                {release.headline && (
                  <span style={{ fontSize: 14.5, fontWeight: 700, letterSpacing: '-0.01em' }}>{release.headline}</span>
                )}
              </div>
              <span style={{ fontSize: 12.5, color: 'var(--ink-3)', fontWeight: 600, whiteSpace: 'nowrap' }}>
                {fmtDate(release.date)}
              </span>
            </div>

            <div className="card-body">
              <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: 12 }}>
                {release.items.map((item) => (
                  <li key={item.title} style={{ display: 'flex', gap: 11 }}>
                    <span
                      aria-hidden
                      style={{ flexShrink: 0, width: 7, height: 7, marginTop: 7, borderRadius: 999, background: 'var(--primary)' }}
                    />
                    <span style={{ fontSize: 14, lineHeight: 1.5 }}>
                      <b style={{ fontWeight: 700 }}>{item.title}</b>
                      <span style={{ color: 'var(--ink-2)' }}> — {item.description}</span>
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
