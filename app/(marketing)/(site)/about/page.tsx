'use client'

import Link from 'next/link'
import { useTranslation } from 'react-i18next'
import { SALES_EMAIL } from '@/lib/marketing/site'
import { IconArrow, IconGlobe, IconPresent, IconShield, IconHeart } from '@/components/marketing/icons'

const VALUES = [
  { key: 'live', Icon: IconPresent },
  { key: 'open', Icon: IconHeart },
  { key: 'privacy', Icon: IconShield },
  { key: 'global', Icon: IconGlobe },
] as const

export default function AboutPage() {
  const { t } = useTranslation()
  const a = (k: string) => t(`marketing.about.${k}`)

  return (
    <>
      <section className="mkt-page-hero">
        <div className="mkt-hero-bg" />
        <div className="mkt-wrap" style={{ position: 'relative' }}>
          <span className="mkt-eyebrow mkt-rise">{a('eyebrow')}</span>
          <h1 className="mkt-h1 mkt-rise mkt-rise-1">{a('title')}</h1>
          <p className="mkt-lead mkt-rise mkt-rise-2">{a('lead')}</p>
        </div>
      </section>

      <section className="mkt-section-tight">
        <div className="mkt-wrap">
          <div className="mkt-row">
            <div>
              <div className="mkt-kicker">{a('story.kicker')}</div>
              <h2 className="mkt-h2">{a('story.title')}</h2>
            </div>
            <div className="mkt-row-visual">
              <p className="mkt-lead" style={{ marginTop: 0 }}>{a('story.p1')}</p>
              <p className="mkt-lead">{a('story.p2')}</p>
              <p className="mkt-lead">{a('story.p3')}</p>
            </div>
          </div>
        </div>
      </section>

      <section className="mkt-section-tight mkt-section-tint">
        <div className="mkt-wrap">
          <div className="mkt-section-head" style={{ marginBottom: 40 }}>
            <div className="mkt-kicker">{a('values.kicker')}</div>
            <h2 className="mkt-h2">{a('values.title')}</h2>
          </div>
          <div className="mkt-grid-4">
            {VALUES.map(({ key, Icon }) => (
              <div key={key} className="mkt-card">
                <div className="mkt-icon"><Icon /></div>
                <h3 className="mkt-h3">{a(`values.${key}.title`)}</h3>
                <p className="mkt-body">{a(`values.${key}.body`)}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="mkt-wrap" style={{ marginTop: 72 }}>
        <div className="mkt-cta">
          <h2 className="mkt-h2">{a('cta.title')}</h2>
          <p>{a('cta.body')}</p>
          <div className="mkt-actions">
            <Link href="/login/?mode=signup" className="mkt-btn mkt-btn-primary mkt-btn-lg">{t('marketing.nav.getStarted')} <IconArrow size={18} /></Link>
            <a href={`mailto:${SALES_EMAIL}`} className="mkt-btn mkt-btn-onnavy mkt-btn-lg">{a('cta.contact')}</a>
          </div>
        </div>
      </section>
    </>
  )
}
