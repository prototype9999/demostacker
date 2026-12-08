'use client'

import Link from 'next/link'
import { useTranslation } from 'react-i18next'
import ProductMock from '@/components/marketing/ProductMock'
import {
  IconArrow, IconBooth, IconChart, IconCheck, IconCloud, IconGlobe, IconGrad, IconMegaphone,
  IconPresent, IconServer, IconShare, IconShield, IconTarget, IconUsers, IconWand,
} from '@/components/marketing/icons'
import { SEAT_UNIT_AMOUNT_USD } from '@/lib/billing/constants'

const PILLARS = [
  { key: 'build', Icon: IconWand },
  { key: 'present', Icon: IconPresent },
  { key: 'share', Icon: IconShare },
  { key: 'measure', Icon: IconChart },
] as const

const ROLES = [
  { key: 'se', Icon: IconTarget },
  { key: 'ae', Icon: IconUsers },
  { key: 'events', Icon: IconMegaphone },
  { key: 'enablement', Icon: IconGrad },
] as const

const TRUST = [
  { key: 'openSource', Icon: IconShield },
  { key: 'offline', Icon: IconBooth },
  { key: 'languages', Icon: IconGlobe },
  { key: 'deploy', Icon: IconServer },
] as const

const FAQ = ['what', 'free', 'ai', 'offline', 'data'] as const

function Checks({ items }: { items: string[] }) {
  return (
    <ul className="mkt-checks">
      {items.map((s) => (
        <li key={s}><IconCheck size={18} />{s}</li>
      ))}
    </ul>
  )
}

export default function HomePage() {
  const { t } = useTranslation()
  const h = (k: string, o?: Record<string, unknown>) => t(`marketing.home.${k}`, o)
  const bullets = (k: string) => [1, 2, 3].map((n) => h(`${k}.b${n}`))

  return (
    <>
      {/* ── Hero ── */}
      <section className="mkt-hero">
        <div className="mkt-hero-bg" />
        <div className="mkt-wrap">
          <div className="mkt-rise">
            <span className="mkt-eyebrow"><span className="mkt-eyebrow-dot" />{h('hero.eyebrow')}</span>
          </div>
          <h1 className="mkt-h1 mkt-rise mkt-rise-1">
            {h('hero.title1')}<br />
            <span className="mkt-accent">{h('hero.title2')}</span>
          </h1>
          <p className="mkt-lead mkt-rise mkt-rise-2">{h('hero.lead')}</p>
          <div className="mkt-actions mkt-rise mkt-rise-3">
            <Link href="/login/?mode=signup" className="mkt-btn mkt-btn-primary mkt-btn-lg">
              {h('hero.ctaPrimary')} <IconArrow size={18} />
            </Link>
            <Link href="/features/" className="mkt-btn mkt-btn-ghost mkt-btn-lg">{h('hero.ctaSecondary')}</Link>
          </div>
          <p className="mkt-hero-note">{h('hero.note', { price: SEAT_UNIT_AMOUNT_USD })}</p>
          <ProductMock />
          <div className="mkt-trust">
            {TRUST.map(({ key, Icon }) => (
              <span key={key} className="mkt-trust-item"><Icon size={18} />{h(`trust.${key}`)}</span>
            ))}
          </div>
        </div>
      </section>

      {/* ── Pillars ── */}
      <section className="mkt-section">
        <div className="mkt-wrap">
          <div className="mkt-section-head">
            <div className="mkt-kicker">{h('pillars.kicker')}</div>
            <h2 className="mkt-h2">{h('pillars.title')}</h2>
            <p className="mkt-lead">{h('pillars.lead')}</p>
          </div>
          <div className="mkt-grid-4">
            {PILLARS.map(({ key, Icon }, i) => (
              <div key={key} className="mkt-card mkt-card-hover">
                <span className="mkt-step-num">0{i + 1}</span>
                <div className="mkt-icon"><Icon /></div>
                <h3 className="mkt-h3">{h(`pillars.${key}.title`)}</h3>
                <p className="mkt-body">{h(`pillars.${key}.body`)}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── Feature rows ── */}
      <section className="mkt-section mkt-section-tint">
        <div className="mkt-wrap">
          <div className="mkt-row">
            <div>
              <div className="mkt-kicker">{h('studio.kicker')}</div>
              <h2 className="mkt-h2">{h('studio.title')}</h2>
              <p className="mkt-lead">{h('studio.body')}</p>
              <Checks items={bullets('studio')} />
            </div>
            <div className="mkt-row-visual mkt-visual">
              <span className="mkt-v-hotspot" style={{ top: 40, right: 56 }} />
              <div className="mkt-vcard mkt-v-steps">
                {[1, 2, 3, 4].map((n) => (
                  <div key={n} className="mkt-v-step" data-on={n === 2}>
                    <span className="mkt-v-step-n">{n}</span>
                    <div>
                      <b>{h(`studio.step${n}`)}</b>
                      <span>{h(`studio.step${n}Sub`)}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="mkt-row" data-flip="true">
            <div>
              <div className="mkt-kicker">{h('booth.kicker')}</div>
              <h2 className="mkt-h2">{h('booth.title')}</h2>
              <p className="mkt-lead">{h('booth.body')}</p>
              <Checks items={bullets('booth')} />
            </div>
            <div className="mkt-row-visual mkt-visual" data-tone="navy">
              <div className="mkt-v-booth">
                <h4>{h('booth.visualTitle')}</h4>
                <p>{h('booth.visualSub')}</p>
                <div className="mkt-v-booth-grid">
                  <span>{h('booth.btn1')}</span>
                  <span>{h('booth.btn2')}</span>
                  <span>{h('booth.btn3')}</span>
                  <span>{h('booth.btn4')}</span>
                </div>
              </div>
            </div>
          </div>

          <div className="mkt-row">
            <div>
              <div className="mkt-kicker">{h('roi.kicker')}</div>
              <h2 className="mkt-h2">{h('roi.title')}</h2>
              <p className="mkt-lead">{h('roi.body')}</p>
              <Checks items={bullets('roi')} />
            </div>
            <div className="mkt-row-visual mkt-visual" data-tone="teal">
              <div className="mkt-vcard mkt-v-roi">
                {[
                  { k: 'row1', v: '$420K', w: 72 },
                  { k: 'row2', v: '$310K', w: 54 },
                  { k: 'row3', v: '$180K', w: 34 },
                ].map((r) => (
                  <div key={r.k}>
                    <div className="mkt-v-roi-row"><span>{h(`roi.${r.k}`)}</span><strong>{r.v}</strong></div>
                    <div className="mkt-v-bar"><i style={{ width: `${r.w}%` }} /></div>
                  </div>
                ))}
                <div className="mkt-v-roi-total">
                  <span>{h('roi.total')}</span>
                  <strong>$910K</strong>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ── Roles ── */}
      <section className="mkt-section">
        <div className="mkt-wrap">
          <div className="mkt-section-head">
            <div className="mkt-kicker">{h('roles.kicker')}</div>
            <h2 className="mkt-h2">{h('roles.title')}</h2>
          </div>
          <div className="mkt-grid-4">
            {ROLES.map(({ key, Icon }) => (
              <div key={key} className="mkt-card">
                <div className="mkt-icon" data-tone="navy"><Icon /></div>
                <h3 className="mkt-h3">{h(`roles.${key}.title`)}</h3>
                <p className="mkt-body">{h(`roles.${key}.body`)}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── Editions ── */}
      <section className="mkt-section mkt-section-tint">
        <div className="mkt-wrap">
          <div className="mkt-section-head">
            <div className="mkt-kicker">{h('editions.kicker')}</div>
            <h2 className="mkt-h2">{h('editions.title')}</h2>
            <p className="mkt-lead">{h('editions.lead')}</p>
          </div>
          <div className="mkt-grid-2" style={{ maxWidth: 940, margin: '0 auto' }}>
            <Link href="/community/" className="mkt-card">
              <div className="mkt-icon" data-tone="teal"><IconServer /></div>
              <h3 className="mkt-h3">{h('editions.ce.title')}</h3>
              <p className="mkt-body">{h('editions.ce.body')}</p>
              <p className="mkt-body" style={{ marginTop: 18 }}><span className="mkt-text-link">{h('editions.ce.cta')} →</span></p>
            </Link>
            <Link href="/pricing/" className="mkt-card">
              <div className="mkt-icon"><IconCloud /></div>
              <h3 className="mkt-h3">{h('editions.cloud.title')}</h3>
              <p className="mkt-body">{h('editions.cloud.body', { price: SEAT_UNIT_AMOUNT_USD })}</p>
              <p className="mkt-body" style={{ marginTop: 18 }}><span className="mkt-text-link">{h('editions.cloud.cta')} →</span></p>
            </Link>
          </div>
        </div>
      </section>

      {/* ── FAQ ── */}
      <section className="mkt-section">
        <div className="mkt-wrap-narrow">
          <div className="mkt-section-head" style={{ marginBottom: 40 }}>
            <div className="mkt-kicker">{h('faq.kicker')}</div>
            <h2 className="mkt-h2">{h('faq.title')}</h2>
          </div>
          <div className="mkt-faq">
            {FAQ.map((k) => (
              <details key={k}>
                <summary>{h(`faq.${k}.q`)}</summary>
                <p>{h(`faq.${k}.a`, { price: SEAT_UNIT_AMOUNT_USD })}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      {/* ── CTA ── */}
      <section className="mkt-wrap">
        <div className="mkt-cta">
          <h2 className="mkt-h2">{h('cta.title')}</h2>
          <p>{h('cta.body')}</p>
          <div className="mkt-actions">
            <Link href="/login/?mode=signup" className="mkt-btn mkt-btn-primary mkt-btn-lg">
              {h('cta.primary')} <IconArrow size={18} />
            </Link>
            <Link href="/pricing/" className="mkt-btn mkt-btn-onnavy mkt-btn-lg">{h('cta.secondary')}</Link>
          </div>
        </div>
      </section>
    </>
  )
}
