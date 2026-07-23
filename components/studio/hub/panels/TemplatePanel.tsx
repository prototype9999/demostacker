'use client'

import { useTranslation } from 'react-i18next'
import type { HubTemplate } from '@/lib/studio/hub-types'
import { TEMPLATES } from '../hub-theme'
import { HubIcons as I } from '../hub-icons'

/** Mini structural sketch per template (pure CSS, from the design mock). */
function TemplateMock({ template }: { template: HubTemplate }) {
  switch (template) {
    case 'event':
      return (
        <span className="tmock">
          <i style={{ height: 4, width: '40%' }} />
          <i style={{ flex: 1, background: '#c9cdf0' }} />
          <span className="fxr" style={{ height: 7 }}>
            <i style={{ flex: 1 }} /><i style={{ flex: 1 }} /><i style={{ flex: 1 }} />
          </span>
        </span>
      )
    case 'exec':
      return (
        <span className="tmock">
          <i style={{ height: 5, width: '80%' }} />
          <i style={{ height: 4, width: '55%' }} />
          <i style={{ height: 4, width: '65%' }} />
          <span className="fxr" style={{ height: 11, marginTop: 'auto' }}>
            <i style={{ flex: 1, background: '#c9cdf0' }} /><i style={{ flex: 1 }} /><i style={{ flex: 1 }} />
          </span>
        </span>
      )
    case 'onboarding':
      return (
        <span className="tmock" style={{ justifyContent: 'center' }}>
          <span className="fxr"><i style={{ width: 9, height: 9, background: '#c9cdf0' }} /><i style={{ flex: 1, height: 9 }} /></span>
          <span className="fxr"><i style={{ width: 9, height: 9, background: '#c9cdf0' }} /><i style={{ flex: 1, height: 9 }} /></span>
          <span className="fxr"><i style={{ width: 9, height: 9, background: '#c9cdf0' }} /><i style={{ flex: 1, height: 9 }} /></span>
        </span>
      )
    case 'qa':
      return (
        <span className="tmock">
          <i style={{ height: 4, width: '50%' }} />
          <span className="fxr" style={{ alignItems: 'center' }}>
            <i style={{ flex: 1, height: 7, background: '#c9cdf0' }} /><i style={{ width: 5, height: 5, borderRadius: 99 }} />
          </span>
          <i style={{ height: 3, width: '85%' }} />
          <i style={{ height: 3, width: '65%' }} />
          <span className="fxr" style={{ alignItems: 'center' }}>
            <i style={{ flex: 1, height: 7, background: '#c9cdf0' }} /><i style={{ width: 5, height: 5, borderRadius: 99 }} />
          </span>
        </span>
      )
    case 'partner':
      return (
        <span className="tmock">
          <span className="fxr" style={{ justifyContent: 'center', alignItems: 'center' }}>
            <i style={{ width: 11, height: 5 }} /><i style={{ width: 3, height: 3, borderRadius: 99 }} /><i style={{ width: 11, height: 5 }} />
          </span>
          <i style={{ height: 4, width: '70%', margin: '0 auto' }} />
          <span className="fxr" style={{ flex: 1 }}>
            <i style={{ flex: 1, background: '#c9cdf0' }} />
            <span style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 3, justifyContent: 'center' }}>
              <i style={{ height: 3 }} /><i style={{ height: 3, width: '70%' }} />
            </span>
          </span>
          <span className="fxr" style={{ flex: 1 }}>
            <span style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 3, justifyContent: 'center' }}>
              <i style={{ height: 3 }} /><i style={{ height: 3, width: '70%' }} />
            </span>
            <i style={{ flex: 1, background: '#c9cdf0' }} />
          </span>
        </span>
      )
    default:
      return (
        <span className="tmock">
          <i style={{ height: 4, width: '60%' }} />
          <span className="fxr" style={{ flex: 1 }}>
            <i style={{ flex: 1.2, background: '#c9cdf0' }} /><i style={{ flex: 1 }} />
          </span>
          <span className="fxr" style={{ height: 8 }}>
            <i style={{ flex: 1 }} /><i style={{ flex: 1 }} /><i style={{ flex: 1 }} />
          </span>
        </span>
      )
  }
}

export default function TemplatePanel({
  template,
  onPick,
}: {
  template: HubTemplate
  onPick: (t: HubTemplate) => void
}) {
  const { t } = useTranslation()
  return (
    <>
      <p className="edhint">{t('contentHub.editor.tplHint')}</p>
      <span className="edsec">{t('contentHub.editor.tplSection')}</span>
      {TEMPLATES.map((def) => {
        const on = def.key === template
        return (
          <button key={def.key} className={`tpl ${on ? 'on' : ''}`} onClick={() => onPick(def.key)}>
            {on && <span className="tplchk">{I.check(11, 3)}</span>}
            <TemplateMock template={def.key} />
            <div>
              <div className="tn">{t(`contentHub.editor.${def.nameKey}`)}</div>
              <div className="td">{t(`contentHub.editor.${def.descKey}`)}</div>
            </div>
          </button>
        )
      })}
    </>
  )
}
