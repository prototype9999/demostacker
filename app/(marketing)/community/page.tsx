'use client'

import Link from 'next/link'
import { useTranslation } from 'react-i18next'
import MarketingShell from '@/components/marketing/MarketingShell'

const GITHUB = 'https://github.com/demostacker/demostacker'

export default function CommunityPage() {
  const { t } = useTranslation()

  const included = [
    t('marketing.community.included1'),
    t('marketing.community.included2'),
    t('marketing.community.included3'),
  ]
  const notIncluded = [
    t('marketing.community.not1'),
    t('marketing.community.not2'),
    t('marketing.community.not3'),
  ]

  return (
    <MarketingShell>
      <div className="mkt-page-intro mkt-rise">
        <div className="mkt-kicker">{t('marketing.community.eyebrow')}</div>
        <h1>{t('marketing.community.title')}</h1>
        <p>{t('marketing.community.sub')}</p>
      </div>

      <section className="mkt-section" style={{ paddingTop: 12 }}>
        <div className="mkt-wrap">
          <div className="mkt-grid-2">
            <div className="mkt-card mkt-rise mkt-rise-delay-1">
              <h3>{t('marketing.community.whoTitle')}</h3>
              <p>{t('marketing.community.whoBody')}</p>
            </div>
            <div className="mkt-card mkt-rise mkt-rise-delay-2">
              <h3>{t('marketing.community.startTitle')}</h3>
              <p style={{ marginBottom: 16 }}>{t('marketing.community.startBody')}</p>
              <a
                href={GITHUB}
                target="_blank"
                rel="noopener noreferrer"
                className="mkt-btn mkt-btn-ghost"
                style={{ padding: '10px 18px', fontSize: 14 }}
              >
                {t('marketing.community.githubCta')}
              </a>
              <p style={{ marginTop: 14, fontSize: 13 }}>
                {t('marketing.community.docsNote')}
              </p>
            </div>
          </div>
        </div>
      </section>

      <section className="mkt-section mkt-section-tint">
        <div className="mkt-wrap">
          <div className="mkt-grid-2">
            <div className="mkt-card">
              <h3>{t('marketing.community.includedTitle')}</h3>
              <ul className="mkt-list" style={{ marginTop: 12 }}>
                {included.map((item) => <li key={item}>{item}</li>)}
              </ul>
            </div>
            <div className="mkt-card">
              <h3>{t('marketing.community.notTitle')}</h3>
              <ul className="mkt-list" style={{ marginTop: 12 }}>
                {notIncluded.map((item) => <li key={item}>{item}</li>)}
              </ul>
            </div>
          </div>
          <div className="mkt-link-row">
            <Link href="/pricing/" className="mkt-text-link">{t('marketing.community.compareCta')}</Link>
          </div>
        </div>
      </section>
    </MarketingShell>
  )
}
