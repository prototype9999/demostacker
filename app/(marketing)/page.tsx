'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import Image from 'next/image'
import { useTranslation } from 'react-i18next'
import LanguageSelector from '@/components/LanguageSelector'
import en from '@/lib/i18n/locales/en.json'

// First paint matches the server (English). After mount, follow the saved locale.
// Reading localStorage during render would hydrate a different language than the server.
function english(key: string, opts?: Record<string, string | number>) {
  const val = key.split('.').reduce<unknown>((obj, part) => {
    if (obj && typeof obj === 'object' && part in obj) return (obj as Record<string, unknown>)[part]
    return undefined
  }, en)
  if (typeof val !== 'string') return key
  if (!opts) return val
  return val.replace(/\{\{(\w+)\}\}/g, (_, name: string) => String(opts[name] ?? ''))
}

function IconBuild() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M12 20h9" />
      <path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z" />
    </svg>
  )
}
function IconOrganize() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <rect x="3" y="3" width="7" height="7" rx="1.5" />
      <rect x="14" y="3" width="7" height="7" rx="1.5" />
      <rect x="3" y="14" width="7" height="7" rx="1.5" />
      <rect x="14" y="14" width="7" height="7" rx="1.5" />
    </svg>
  )
}
function IconPresent() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <rect x="2" y="4" width="20" height="14" rx="2" />
      <path d="M8 22h8M12 18v4" />
    </svg>
  )
}
function IconShare() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <circle cx="18" cy="5" r="3" />
      <circle cx="6" cy="12" r="3" />
      <circle cx="18" cy="19" r="3" />
      <path d="m8.6 13.5 6.8 4M15.4 6.5l-6.8 4" />
    </svg>
  )
}
function IconHub() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M4 10.5 12 4l8 6.5V20a1 1 0 0 1-1 1h-5v-6H10v6H5a1 1 0 0 1-1-1z" />
    </svg>
  )
}
function IconPen() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M12 19l7-7 3 3-7 7-3-3z" />
      <path d="M18 13l-1.5-7.5L2 2l3.5 14.5L13 18l5-5z" />
      <path d="M2 2l7.6 7.6" />
    </svg>
  )
}
function IconBooth() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <rect x="3" y="3" width="18" height="18" rx="2" />
      <path d="M8 16h8M9 8h6v4H9z" />
    </svg>
  )
}
function IconCalc() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <rect x="5" y="3" width="14" height="18" rx="2" />
      <path d="M8 7h8M8 12h2M12 12h2M16 12h0M8 16h2M12 16h2" />
    </svg>
  )
}
function Tick() {
  return (
    <span className="mkt-tick" aria-hidden>
      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
        <path d="M20 6 9 17l-5-5" />
      </svg>
    </span>
  )
}

export default function LandingPage() {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const [live, setLive] = useState(false)
  useEffect(() => { setLive(true) }, [])
  const tr = (key: string, opts?: Record<string, string | number>) => (
    live ? String(t(key, opts)) : english(key, opts)
  )
  const close = () => setOpen(false)
  const year = new Date().getFullYear()

  return (
    <div className="mkt">
      <nav className="mkt-nav">
        <div className="mkt-wrap mkt-nav-inner">
          <Link href="/" aria-label="DemoStacker">
            <Image src="/demostacker_logo.png" alt="DemoStacker" width={200} height={48} priority style={{ height: 38, width: 'auto' }} />
          </Link>
          <div className="mkt-links">
            <a href="#product">{tr('site.nav.product')}</a>
            <a href="#studio">{tr('site.nav.studio')}</a>
            <a href="#present">{tr('site.nav.present')}</a>
            <a href="#share">{tr('site.nav.share')}</a>
            <Link href="/whats-new">{tr('site.nav.whatsNew')}</Link>
            <Link href="/help">{tr('site.nav.help')}</Link>
          </div>
          <div className="mkt-nav-actions">
            <LanguageSelector tone="onLight" />
            <Link href="/login" className="mkt-signin">{tr('site.nav.signIn')}</Link>
            <button
              type="button"
              className="mkt-burger"
              aria-expanded={open}
              aria-controls="mkt-drawer"
              aria-label={tr('site.nav.menu')}
              onClick={() => setOpen((v) => !v)}
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
                <path d="M4 7h16M4 12h16M4 17h16" />
              </svg>
            </button>
          </div>
        </div>
        <div id="mkt-drawer" className={open ? 'mkt-drawer open' : 'mkt-drawer'}>
          <div className="mkt-drawer-lang"><LanguageSelector tone="onLight" /></div>
          <a href="#product" onClick={close}>{tr('site.nav.product')}</a>
          <a href="#studio" onClick={close}>{tr('site.nav.studio')}</a>
          <a href="#present" onClick={close}>{tr('site.nav.present')}</a>
          <a href="#share" onClick={close}>{tr('site.nav.share')}</a>
          <Link href="/whats-new" onClick={close}>{tr('site.nav.whatsNew')}</Link>
          <Link href="/help" onClick={close}>{tr('site.nav.help')}</Link>
        </div>
      </nav>

      <header className="mkt-hero">
        <div className="mkt-wrap mkt-hero-grid">
          <div>
            <div className="mkt-eyebrow">{tr('site.hero.eyebrow')}</div>
            <h1>
              {tr('site.hero.line1')}
              <span>{tr('site.hero.line2')}</span>
            </h1>
            <p className="mkt-lead">{tr('site.hero.sub')}</p>
            <div className="mkt-cta-row">
              <Link href="/login" className="mkt-btn mkt-btn-primary">
                {tr('site.hero.primary')} <span aria-hidden>→</span>
              </Link>
              <a href="#product" className="mkt-btn mkt-btn-ghost">
                {tr('site.hero.secondary')} <span aria-hidden>↓</span>
              </a>
            </div>
          </div>

          <div className="mkt-stage" aria-hidden>
            <div className="mkt-window">
              <div className="mkt-chrome">
                <div className="mkt-dots"><i /><i /><i /></div>
                <div className="mkt-url">{tr('site.hero.url')}</div>
              </div>
              <div className="mkt-canvas">
                <div className="mkt-rail">
                  <p>{tr('site.hero.steps')}</p>
                  <span><b>1</b> {tr('site.hero.step1')}</span>
                  <span className="on"><b>2</b> {tr('site.hero.step2')}</span>
                  <span><b>3</b> {tr('site.hero.step3')}</span>
                </div>
                <div className="mkt-screen">
                  <div className="mkt-blocks"><div /><div /><div /></div>
                  <div className="mkt-row">
                    <div className="mkt-tile">
                      <small>{tr('site.hero.tileLabel')}</small>
                      <em>{tr('site.hero.tileValue')}</em>
                      <div className="mkt-bars"><i /><i /><i /><i /><i /></div>
                      <div className="mkt-beacon" />
                    </div>
                    <div className="mkt-tile">
                      <small>{tr('site.hero.tile2Label')}</small>
                      <div className="mkt-scen"><i /><i className="on" /><i /></div>
                      <em>{tr('site.hero.tile2Value')}</em>
                    </div>
                  </div>
                  <div className="mkt-callout">
                    <strong>{tr('site.hero.calloutTitle')}</strong>
                    <p>{tr('site.hero.calloutBody')}</p>
                    <span className="mkt-fakebtn">{tr('site.hero.continue')}</span>
                  </div>
                  <div className="mkt-progress"><i className="on" /><i className="on" /><i /></div>
                </div>
              </div>
            </div>
            <span className="mkt-chip a"><i className="mkt-dot" />{tr('site.hero.chipVideo')}</span>
            <span className="mkt-chip b"><i className="mkt-dot" />{tr('site.hero.chipSandbox')}</span>
            <span className="mkt-chip c"><i className="mkt-dot" />{tr('site.hero.chipBooth')}</span>
          </div>
        </div>
      </header>

      <section className="mkt-problem" id="product">
        <div className="mkt-wrap">
          <p>
            {tr('site.problem.title')}{' '}
            <span>{tr('site.problem.body')}</span>
          </p>
          <div className="mkt-verbs">
            <article className="mkt-verb">
              <IconBuild />
              <h3>{tr('site.verbs.buildTitle')}</h3>
              <p>{tr('site.verbs.buildBody')}</p>
            </article>
            <article className="mkt-verb">
              <IconOrganize />
              <h3>{tr('site.verbs.organizeTitle')}</h3>
              <p>{tr('site.verbs.organizeBody')}</p>
            </article>
            <article className="mkt-verb">
              <IconPresent />
              <h3>{tr('site.verbs.presentTitle')}</h3>
              <p>{tr('site.verbs.presentBody')}</p>
            </article>
            <article className="mkt-verb">
              <IconShare />
              <h3>{tr('site.verbs.shareTitle')}</h3>
              <p>{tr('site.verbs.shareBody')}</p>
            </article>
          </div>
        </div>
      </section>

      <section className="mkt-section" id="studio">
        <div className="mkt-wrap">
          <div className="mkt-center">
            <p className="mkt-kicker">{tr('site.studio.eyebrow')}</p>
            <h2 className="mkt-h2">{tr('site.studio.title')}</h2>
            <p className="mkt-sub">{tr('site.studio.sub')}</p>
          </div>
          <div className="mkt-grid-3">
            <article className="mkt-card">
              <div className="mkt-preview" aria-hidden>
                <div className="mkt-mini-hot" />
                <div className="mkt-mini-card"><i /><i /></div>
              </div>
              <h3>{tr('site.studio.standardTitle')}</h3>
              <p>{tr('site.studio.standardBody')}</p>
            </article>
            <article className="mkt-card">
              <div className="mkt-preview" aria-hidden>
                <div className="mkt-film"><i /><i /><i /><i /><i /><i /></div>
              </div>
              <h3>{tr('site.studio.videoTitle')}</h3>
              <p>{tr('site.studio.videoBody')}</p>
            </article>
            <article className="mkt-card">
              <div className="mkt-preview" aria-hidden>
                <div className="mkt-code"><i /><i /><i /><i /></div>
              </div>
              <h3>
                {tr('site.studio.sandboxTitle')}
                <span className="mkt-badge">{tr('site.studio.beta')}</span>
              </h3>
              <p>{tr('site.studio.sandboxBody')}</p>
            </article>
          </div>
        </div>
      </section>

      <section className="mkt-section alt" id="present">
        <div className="mkt-wrap">
          <div className="mkt-center">
            <p className="mkt-kicker">{tr('site.present.eyebrow')}</p>
            <h2 className="mkt-h2">{tr('site.present.title')}</h2>
            <p className="mkt-sub">{tr('site.present.sub')}</p>
          </div>
          <div className="mkt-grid-2">
            <article className="mkt-card">
              <div className="mkt-ic"><IconHub /></div>
              <h3>{tr('site.present.hubTitle')}</h3>
              <p>{tr('site.present.hubBody')}</p>
            </article>
            <article className="mkt-card">
              <div className="mkt-ic"><IconPen /></div>
              <h3>{tr('site.present.annotateTitle')}</h3>
              <p>{tr('site.present.annotateBody')}</p>
            </article>
            <article className="mkt-card">
              <div className="mkt-ic"><IconBooth /></div>
              <h3>{tr('site.present.boothTitle')}</h3>
              <p>{tr('site.present.boothBody')}</p>
            </article>
            <article className="mkt-card">
              <div className="mkt-ic"><IconCalc /></div>
              <h3>{tr('site.present.roiTitle')}</h3>
              <p>{tr('site.present.roiBody')}</p>
            </article>
          </div>
        </div>
      </section>

      <section className="mkt-section" id="share">
        <div className="mkt-wrap mkt-split">
          <div>
            <p className="mkt-kicker">{tr('site.share.eyebrow')}</p>
            <h2 className="mkt-h2">{tr('site.share.title')}</h2>
            <p className="mkt-sub">{tr('site.share.sub')}</p>
            <ul className="mkt-points">
              <li><Tick /><span><strong>{tr('site.share.colleagueTitle')}</strong> {tr('site.share.colleagueBody')}</span></li>
              <li><Tick /><span><strong>{tr('site.share.linkTitle')}</strong> {tr('site.share.linkBody')}</span></li>
              <li><Tick /><span><strong>{tr('site.share.analyticsTitle')}</strong> {tr('site.share.analyticsBody')}</span></li>
              <li><Tick /><span><strong>{tr('site.share.offlineTitle')}</strong> {tr('site.share.offlineBody')}</span></li>
            </ul>
          </div>
          <div className="mkt-dialog" aria-hidden>
            <header>
              <b>{tr('site.share.dialogTitle')}</b>
              <span className="mkt-badge">{tr('site.share.dialogLive')}</span>
            </header>
            <div className="mkt-seg">
              <span className="on">{tr('site.share.dialogPeople')}</span>
              <span>{tr('site.share.dialogLink')}</span>
            </div>
            <div className="mkt-person">
              <div className="mkt-avatar">R</div>
              <div><b>{tr('site.share.person1')}</b><small>{tr('site.share.person1Meta')}</small></div>
              <span className="mkt-status hot">{tr('site.share.hot')}</span>
            </div>
            <div className="mkt-person">
              <div className="mkt-avatar">A</div>
              <div><b>{tr('site.share.person2')}</b><small>{tr('site.share.person2Meta')}</small></div>
              <span className="mkt-status eng">{tr('site.share.engaged')}</span>
            </div>
            <div className="mkt-gate">
              {tr('site.share.gate')}
              <span className="mkt-switch"><i /></span>
            </div>
          </div>
        </div>
      </section>

      <section className="mkt-section alt" id="flow">
        <div className="mkt-wrap">
          <div className="mkt-center">
            <p className="mkt-kicker">{tr('site.flow.eyebrow')}</p>
            <h2 className="mkt-h2">{tr('site.flow.title')}</h2>
          </div>
          <div className="mkt-steps">
            {(['1', '2', '3', '4'] as const).map((n) => (
              <article key={n} className="mkt-step">
                <em>0{n}</em>
                <h3>{tr(`site.flow.s${n}t`)}</h3>
                <p>{tr(`site.flow.s${n}b`)}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="mkt-section">
        <div className="mkt-wrap">
          <div className="mkt-center">
            <p className="mkt-kicker">{tr('site.platform.eyebrow')}</p>
            <h2 className="mkt-h2">{tr('site.platform.title')}</h2>
          </div>
          <div className="mkt-platform">
            <article>
              <div className="mkt-ic" aria-hidden>
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" /></svg>
              </div>
              <h3>{tr('site.platform.rolesTitle')}</h3>
              <p>{tr('site.platform.rolesBody')}</p>
            </article>
            <article>
              <div className="mkt-ic" aria-hidden>
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="13.5" cy="6.5" r="2.5" /><circle cx="17.5" cy="10.5" r="2.5" /><circle cx="8.5" cy="7.5" r="2.5" /><circle cx="6.5" cy="12.5" r="2.5" /><path d="M12 22a7 7 0 0 0 7-7c0-2-1-3.5-3-4.5" /></svg>
              </div>
              <h3>{tr('site.platform.themeTitle')}</h3>
              <p>{tr('site.platform.themeBody')}</p>
            </article>
            <article>
              <div className="mkt-ic" aria-hidden>
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18" /></svg>
              </div>
              <h3>{tr('site.platform.langTitle')}</h3>
              <p>{tr('site.platform.langBody')}</p>
            </article>
            <article>
              <div className="mkt-ic" aria-hidden>
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><rect x="4" y="11" width="16" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4" /></svg>
              </div>
              <h3>{tr('site.platform.secureTitle')}</h3>
              <p>{tr('site.platform.secureBody')}</p>
            </article>
          </div>
        </div>
      </section>

      <section className="mkt-cta">
        <div className="mkt-wrap">
          <h2>{tr('site.cta.title')}</h2>
          <p>{tr('site.cta.body')}</p>
          <Link href="/login" className="mkt-btn mkt-btn-primary">
            {tr('site.cta.button')} <span aria-hidden>→</span>
          </Link>
        </div>
      </section>

      <footer className="mkt-footer">
        <div className="mkt-wrap">
          <nav>
            <Link href="/privacy">{tr('site.footer.privacy')}</Link>
            <Link href="/whats-new">{tr('site.nav.whatsNew')}</Link>
            <Link href="/help">{tr('site.nav.help')}</Link>
          </nav>
          {tr('site.footer.rights', { year })}
        </div>
      </footer>
    </div>
  )
}
