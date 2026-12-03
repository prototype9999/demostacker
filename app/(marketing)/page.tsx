'use client'

import Link from 'next/link'
import { useTranslation } from 'react-i18next'
import MarketingShell from '@/components/marketing/MarketingShell'

export default function LandingPage() {
  const { t } = useTranslation()

  const teasers = [
    { title: t('marketing.home.teaseHub'), body: t('marketing.home.teaseHubBody') },
    { title: t('marketing.home.teaseAnnotate'), body: t('marketing.home.teaseAnnotateBody') },
    { title: t('marketing.home.teaseRoi'), body: t('marketing.home.teaseRoiBody') },
  ]

  return (
    <MarketingShell>
      <section className="mkt-hero">
        <div className="mkt-hero-grid" aria-hidden />
        <div className="mkt-hero-glow" aria-hidden />
        <div className="mkt-wrap-narrow mkt-rise">
          <div className="mkt-eyebrow">{t('marketing.home.eyebrow')}</div>
          <h1 className="mkt-h1">{t('marketing.home.headline1')}</h1>
          <h1 className="mkt-h1 mkt-h1-accent">{t('marketing.home.headline2')}</h1>
          <p className="mkt-lead">{t('marketing.home.sub')}</p>
          <div className="mkt-actions">
            <Link href="/login/" className="mkt-btn mkt-btn-primary">{t('marketing.home.ctaSignIn')} →</Link>
            <Link href="/features/" className="mkt-btn mkt-btn-ghost">{t('marketing.home.ctaFeatures')}</Link>
            <Link href="/pricing/" className="mkt-btn mkt-btn-ghost">{t('marketing.home.ctaPricing')}</Link>
          </div>
        </div>
      </section>

      <section className="mkt-section">
        <div className="mkt-wrap">
          <div className="mkt-section-head mkt-rise mkt-rise-delay-1">
            <div className="mkt-kicker">{t('marketing.home.teaseEyebrow')}</div>
            <h2>{t('marketing.home.teaseTitle')}</h2>
          </div>
          <div className="mkt-grid-3">
            {teasers.map((item, i) => (
              <Link
                key={item.title}
                href="/features/"
                className={`mkt-chip mkt-rise mkt-rise-delay-${i + 1}`}
              >
                <strong>{item.title}</strong>
                <span>{item.body}</span>
              </Link>
            ))}
          </div>
          <div className="mkt-link-row">
            <Link href="/features/" className="mkt-text-link">{t('marketing.home.teaseCta')}</Link>
          </div>
        </div>
      </section>

      <section className="mkt-section mkt-section-tint">
        <div className="mkt-wrap">
          <div className="mkt-section-head">
            <div className="mkt-kicker">{t('marketing.home.editionsEyebrow')}</div>
            <h2>{t('marketing.home.editionsTitle')}</h2>
          </div>
          <div className="mkt-grid-2">
            <div className="mkt-card">
              <h3>{t('marketing.home.cloudTitle')}</h3>
              <p style={{ marginBottom: 18 }}>{t('marketing.home.cloudBody')}</p>
              <Link href="/pricing/" className="mkt-text-link">{t('marketing.home.cloudCta')}</Link>
            </div>
            <div className="mkt-card">
              <h3>{t('marketing.home.ceTitle')}</h3>
              <p style={{ marginBottom: 18 }}>{t('marketing.home.ceBody')}</p>
              <Link href="/community/" className="mkt-text-link">{t('marketing.home.ceCta')}</Link>
            </div>
          </div>
        </div>
      </section>

      <section className="mkt-section mkt-section-navy">
        <div
          aria-hidden
          style={{
            position: 'absolute', top: '50%', right: '-5%', transform: 'translateY(-50%)',
            width: 500, height: 500, borderRadius: '50%', pointerEvents: 'none',
            background: 'radial-gradient(circle, rgba(250,122,5,0.15) 0%, transparent 65%)',
          }}
        />
        <div className="mkt-wrap-narrow" style={{ textAlign: 'center', position: 'relative' }}>
          <div className="mkt-section-head" style={{ marginBottom: 20 }}>
            <h2>{t('marketing.home.finalTitle')}</h2>
          </div>
          <p style={{ fontSize: 17, color: 'rgba(255,255,255,0.65)', margin: '0 0 36px', lineHeight: 1.7 }}>
            {t('marketing.home.finalBody')}
          </p>
          <Link href="/login/" className="mkt-btn mkt-btn-primary">{t('marketing.home.finalCta')}</Link>
        </div>
      </section>
    </MarketingShell>
  )
}
