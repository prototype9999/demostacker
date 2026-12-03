'use client'

import Link from 'next/link'
import { useTranslation } from 'react-i18next'
import MarketingShell from '@/components/marketing/MarketingShell'

function IconHub() {
  return (
    <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="3" width="7" height="7" rx="1" />
      <rect x="14" y="3" width="7" height="7" rx="1" />
      <rect x="3" y="14" width="7" height="7" rx="1" />
      <rect x="14" y="14" width="7" height="7" rx="1" />
    </svg>
  )
}

function IconAnnotate() {
  return (
    <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 20h9" />
      <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4 12.5-12.5z" />
    </svg>
  )
}

function IconCalc() {
  return (
    <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <line x1="18" y1="20" x2="18" y2="10" />
      <line x1="12" y1="20" x2="12" y2="4" />
      <line x1="6" y1="20" x2="6" y2="14" />
    </svg>
  )
}

export default function FeaturesPage() {
  const { t } = useTranslation()

  const features = [
    { Icon: IconHub, title: t('marketing.features.hubTitle'), body: t('marketing.features.hubBody') },
    { Icon: IconAnnotate, title: t('marketing.features.annotateTitle'), body: t('marketing.features.annotateBody') },
    { Icon: IconCalc, title: t('marketing.features.roiTitle'), body: t('marketing.features.roiBody') },
  ]

  const steps = [
    { n: '01', title: t('marketing.features.step1Title'), body: t('marketing.features.step1Body') },
    { n: '02', title: t('marketing.features.step2Title'), body: t('marketing.features.step2Body') },
    { n: '03', title: t('marketing.features.step3Title'), body: t('marketing.features.step3Body') },
  ]

  return (
    <MarketingShell>
      <div className="mkt-page-intro mkt-rise">
        <div className="mkt-kicker">{t('marketing.features.eyebrow')}</div>
        <h1>{t('marketing.features.title')}</h1>
        <p>{t('marketing.features.sub')}</p>
      </div>

      <section className="mkt-section" style={{ paddingTop: 24 }}>
        <div className="mkt-wrap">
          <div className="mkt-grid-3">
            {features.map(({ Icon, title, body }, i) => (
              <div key={title} className={`mkt-card mkt-rise mkt-rise-delay-${i + 1}`}>
                <div className="mkt-icon"><Icon /></div>
                <h3>{title}</h3>
                <p>{body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="mkt-section mkt-section-tint">
        <div className="mkt-wrap">
          <div className="mkt-section-head">
            <div className="mkt-kicker">{t('marketing.features.howEyebrow')}</div>
            <h2>{t('marketing.features.howTitle')}</h2>
          </div>
          <div className="mkt-grid-3">
            {steps.map(({ n, title, body }) => (
              <div key={n} className="mkt-card">
                <div className="mkt-step-num">{n}</div>
                <h3>{title}</h3>
                <p>{body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="mkt-section">
        <div className="mkt-wrap-narrow" style={{ textAlign: 'center' }}>
          <h2 style={{ fontSize: 28, fontWeight: 800, color: 'var(--mkt-navy)', margin: '0 0 20px' }}>
            {t('marketing.features.ctaTitle')}
          </h2>
          <div className="mkt-actions">
            <Link href="/pricing/" className="mkt-btn mkt-btn-primary">{t('marketing.features.ctaPricing')}</Link>
            <Link href="/community/" className="mkt-btn mkt-btn-ghost">{t('marketing.features.ctaCommunity')}</Link>
            <Link href="/login/" className="mkt-btn mkt-btn-ghost">{t('marketing.features.ctaSignIn')}</Link>
          </div>
        </div>
      </section>
    </MarketingShell>
  )
}
