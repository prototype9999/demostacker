'use client'

import Link from 'next/link'
import { useTranslation } from 'react-i18next'
import {
  IconArrow, IconBell, IconBooth, IconCalc, IconCode, IconGlobe, IconLayers, IconLibrary, IconLink,
  IconPalette, IconPen, IconPuzzle, IconSpark, IconUsb, IconUsers, IconVideo, IconWand,
} from '@/components/marketing/icons'

type Item = { key: string; Icon: (p: { size?: number }) => React.ReactElement; tag?: 'beta' | 'cloud' }

const GROUPS: { key: string; items: Item[] }[] = [
  {
    key: 'build',
    items: [
      { key: 'standard', Icon: IconWand },
      { key: 'videoMix', Icon: IconVideo },
      { key: 'sandbox', Icon: IconCode, tag: 'beta' },
      { key: 'library', Icon: IconLibrary },
      { key: 'extension', Icon: IconPuzzle },
      { key: 'themes', Icon: IconPalette },
    ],
  },
  {
    key: 'present',
    items: [
      { key: 'stacks', Icon: IconLayers },
      { key: 'booth', Icon: IconBooth },
      { key: 'annotate', Icon: IconPen },
      { key: 'offline', Icon: IconUsb },
    ],
  },
  {
    key: 'share',
    items: [
      { key: 'links', Icon: IconLink },
      { key: 'analytics', Icon: IconBell },
      { key: 'roi', Icon: IconCalc },
      { key: 'teams', Icon: IconUsers },
      { key: 'languages', Icon: IconGlobe },
      { key: 'ai', Icon: IconSpark, tag: 'cloud' },
    ],
  },
]

export default function FeaturesPage() {
  const { t } = useTranslation()
  const f = (k: string) => t(`marketing.features.${k}`)

  return (
    <>
      <section className="mkt-page-hero">
        <div className="mkt-hero-bg" />
        <div className="mkt-wrap" style={{ position: 'relative' }}>
          <span className="mkt-eyebrow mkt-rise">{f('eyebrow')}</span>
          <h1 className="mkt-h1 mkt-rise mkt-rise-1">{f('title')}</h1>
          <p className="mkt-lead mkt-rise mkt-rise-2">{f('lead')}</p>
        </div>
      </section>

      {GROUPS.map((g, gi) => (
        <section key={g.key} className={`mkt-section-tight${gi % 2 === 1 ? ' mkt-section-tint' : ''}`}>
          <div className="mkt-wrap">
            <div style={{ marginBottom: 36, maxWidth: 640 }}>
              <div className="mkt-kicker">{f(`groups.${g.key}.kicker`)}</div>
              <h2 className="mkt-h2">{f(`groups.${g.key}.title`)}</h2>
            </div>
            <div className="mkt-grid-3">
              {g.items.map(({ key, Icon, tag }) => (
                <div key={key} className="mkt-card mkt-card-hover">
                  <div className="mkt-icon" data-tone={tag === 'cloud' ? 'navy' : undefined}><Icon /></div>
                  <h3 className="mkt-h3">
                    {f(`items.${key}.title`)}
                    {tag && <span className="mkt-pill">{f(`tags.${tag}`)}</span>}
                  </h3>
                  <p className="mkt-body">{f(`items.${key}.body`)}</p>
                </div>
              ))}
            </div>
          </div>
        </section>
      ))}

      <section className="mkt-wrap" style={{ marginTop: 72 }}>
        <div className="mkt-cta">
          <h2 className="mkt-h2">{f('cta.title')}</h2>
          <p>{f('cta.body')}</p>
          <div className="mkt-actions">
            <Link href="/login/?mode=signup" className="mkt-btn mkt-btn-primary mkt-btn-lg">
              {t('marketing.nav.getStarted')} <IconArrow size={18} />
            </Link>
            <Link href="/pricing/" className="mkt-btn mkt-btn-onnavy mkt-btn-lg">{f('cta.secondary')}</Link>
          </div>
        </div>
      </section>
    </>
  )
}
