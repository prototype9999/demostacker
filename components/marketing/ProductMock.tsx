'use client'

import { useTranslation } from 'react-i18next'
import { IconShare } from './icons'

// Brand-neutral, pure HTML/CSS rendering of the app for the homepage hero —
// no customer screenshots, so nothing third-party ships on the public site.
export default function ProductMock() {
  const { t } = useTranslation()
  const m = (k: string) => t(`marketing.mock.${k}`)
  return (
    <div className="mkt-mock-stage" aria-hidden="true">
      <div className="mkt-mock">
        <div className="mkt-mock-bar">
          <div className="mkt-mock-dots"><i /><i /><i /></div>
          <div className="mkt-mock-tabs">
            <span>{m('tabStudio')}</span>
            <span data-on="true">{m('tabHub')}</span>
            <span>{m('tabRoi')}</span>
            <span>{m('tabBooth')}</span>
          </div>
        </div>
        <div className="mkt-mock-body">
          <div className="mkt-mock-side">
            <div className="mkt-mock-side-h">{m('stacks')}</div>
            <div className="mkt-mock-side-item" data-on="true"><i />{m('stack1')}</div>
            <div className="mkt-mock-side-item"><i />{m('stack2')}</div>
            <div className="mkt-mock-side-item"><i />{m('stack3')}</div>
            <div className="mkt-mock-side-item"><i />{m('stack4')}</div>
          </div>
          <div className="mkt-mock-main">
            <div className="mkt-mock-title">
              <b>{m('stack1')}</b>
              <span className="mkt-mock-live">{m('live')}</span>
            </div>
            <div className="mkt-mock-grid">
              {(['demo1', 'demo2', 'demo3'] as const).map((d, i) => (
                <div className="mkt-mock-tile" key={d}>
                  <div className="mkt-mock-thumb"><span className="mkt-mock-play" /></div>
                  <div className="mkt-mock-tile-meta">
                    <b>{m(d)}</b>
                    <span>{m(i === 1 ? 'typeVideo' : i === 2 ? 'typeSandbox' : 'typeInteractive')}</span>
                  </div>
                </div>
              ))}
            </div>
            <div className="mkt-mock-chart">
              {[38, 52, 44, 66, 58, 74, 63, 88].map((h, i) => <i key={i} style={{ height: `${h}%` }} />)}
            </div>
          </div>
        </div>
      </div>

      <div className="mkt-float mkt-float-roi">
        <small>{m('roiLabel')}</small>
        <strong>$1.2M</strong>
        <span>{m('roiSub')}</span>
        <div className="mkt-float-btn">{m('roiPdf')}</div>
      </div>

      <div className="mkt-float mkt-float-share">
        <div className="mkt-float-icon"><IconShare size={18} /></div>
        <div>
          <b>{m('shareTitle')}</b>
          <span>{m('shareSub')}</span>
        </div>
      </div>

      <svg className="mkt-annotate" width="190" height="90" viewBox="0 0 190 90" style={{ left: '38%', top: 150 }}>
        <path d="M8 60 C 40 10, 120 6, 170 40 M150 26 L172 41 L148 50" fill="none" stroke="var(--primary)" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </div>
  )
}
