'use client'

import Link from 'next/link'
import { useTranslation } from 'react-i18next'
import { CONTRIBUTING_URL, GITHUB_REPO_URL, ISSUES_URL, SELF_HOST_GUIDE_URL } from '@/lib/marketing/site'
import {
  IconArrow, IconBooth, IconCheck, IconCloud, IconCode, IconGithub, IconHeart, IconPuzzle, IconServer, IconUsb,
} from '@/components/marketing/icons'

const INCLUDED = ['studio', 'hubs', 'sharing', 'roi', 'orgs', 'languages'] as const
const DEPLOY = [
  { key: 'docker', Icon: IconServer },
  { key: 'vercel', Icon: IconCloud },
  { key: 'usb', Icon: IconUsb },
] as const
const CONTRIB = [
  { key: 'code', Icon: IconCode, href: CONTRIBUTING_URL },
  { key: 'issues', Icon: IconPuzzle, href: ISSUES_URL },
  { key: 'star', Icon: IconHeart, href: GITHUB_REPO_URL },
] as const

export default function CommunityPage() {
  const { t } = useTranslation()
  const c = (k: string) => t(`marketing.community.${k}`)

  return (
    <>
      <section className="mkt-page-hero">
        <div className="mkt-hero-bg" />
        <div className="mkt-wrap" style={{ position: 'relative' }}>
          <span className="mkt-eyebrow mkt-rise"><IconGithub size={14} /> {c('eyebrow')}</span>
          <h1 className="mkt-h1 mkt-rise mkt-rise-1">{c('title')}</h1>
          <p className="mkt-lead mkt-rise mkt-rise-2">{c('lead')}</p>
          <div className="mkt-actions mkt-rise mkt-rise-3">
            <a href={GITHUB_REPO_URL} target="_blank" rel="noopener noreferrer" className="mkt-btn mkt-btn-primary mkt-btn-lg">
              <IconGithub /> {c('ctaGithub')}
            </a>
            <a href={SELF_HOST_GUIDE_URL} target="_blank" rel="noopener noreferrer" className="mkt-btn mkt-btn-ghost mkt-btn-lg">
              {c('ctaGuide')}
            </a>
          </div>
        </div>
      </section>

      <section className="mkt-section-tight">
        <div className="mkt-wrap">
          <div className="mkt-row">
            <div>
              <div className="mkt-kicker">{c('included.kicker')}</div>
              <h2 className="mkt-h2">{c('included.title')}</h2>
              <p className="mkt-lead">{c('included.body')}</p>
              <ul className="mkt-checks">
                {INCLUDED.map((k) => <li key={k}><IconCheck size={18} />{c(`included.items.${k}`)}</li>)}
              </ul>
            </div>
            <div className="mkt-row-visual">
              <pre className="mkt-code">
                <span className="c"># {c('quickstart.comment1')}</span>{'\n'}
                <span className="p">$ </span>git clone {GITHUB_REPO_URL}.git{'\n'}
                <span className="p">$ </span>cd demostacker && npm install{'\n'}
                {'\n'}
                <span className="c"># {c('quickstart.comment2')}</span>{'\n'}
                <span className="p">$ </span>npm run dev{'\n'}
                {'\n'}
                <span className="c"># {c('quickstart.comment3')}</span>{'\n'}
                <span className="p">$ </span>cp .env.example .env{'\n'}
                <span className="p">$ </span>docker compose up --build
              </pre>
            </div>
          </div>
        </div>
      </section>

      <section className="mkt-section-tight mkt-section-tint">
        <div className="mkt-wrap">
          <div className="mkt-section-head" style={{ marginBottom: 40 }}>
            <div className="mkt-kicker">{c('deploy.kicker')}</div>
            <h2 className="mkt-h2">{c('deploy.title')}</h2>
          </div>
          <div className="mkt-grid-3">
            {DEPLOY.map(({ key, Icon }) => (
              <div key={key} className="mkt-card">
                <div className="mkt-icon" data-tone="teal"><Icon /></div>
                <h3 className="mkt-h3">{c(`deploy.${key}.title`)}</h3>
                <p className="mkt-body">{c(`deploy.${key}.body`)}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="mkt-section-tight">
        <div className="mkt-wrap">
          <div className="mkt-section-head" style={{ marginBottom: 40 }}>
            <div className="mkt-kicker">{c('contribute.kicker')}</div>
            <h2 className="mkt-h2">{c('contribute.title')}</h2>
            <p className="mkt-lead">{c('contribute.body')}</p>
          </div>
          <div className="mkt-grid-3">
            {CONTRIB.map(({ key, Icon, href }) => (
              <a key={key} href={href} target="_blank" rel="noopener noreferrer" className="mkt-card">
                <div className="mkt-icon"><Icon /></div>
                <h3 className="mkt-h3">{c(`contribute.${key}.title`)}</h3>
                <p className="mkt-body">{c(`contribute.${key}.body`)}</p>
              </a>
            ))}
          </div>
        </div>
      </section>

      <section className="mkt-wrap" style={{ marginTop: 40 }}>
        <div className="mkt-cta">
          <div className="mkt-icon" style={{ margin: '0 auto 18px', background: 'rgba(255,255,255,.1)', borderColor: 'transparent', color: '#fff' }}><IconBooth /></div>
          <h2 className="mkt-h2">{c('cloudCta.title')}</h2>
          <p>{c('cloudCta.body')}</p>
          <div className="mkt-actions">
            <Link href="/pricing/" className="mkt-btn mkt-btn-primary mkt-btn-lg">{c('cloudCta.cta')} <IconArrow size={18} /></Link>
          </div>
        </div>
      </section>
    </>
  )
}
