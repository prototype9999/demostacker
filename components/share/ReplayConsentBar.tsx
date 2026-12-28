'use client'

import { useTranslation } from 'react-i18next'
import PrivacyLink from '@/components/PrivacyLink'
import type { ReplayConsent } from '@/lib/studio/replay-consent'

const btn = 'px-4 py-2 rounded-lg text-sm font-semibold'

/**
 * Asks a share viewer before session replay starts. Both answers look the same and
 * the content stays usable behind the bar. While replay is on, a small "Stop" control
 * stays visible, so withdrawing is as easy as allowing.
 */
export default function ReplayConsentBar({
  consent,
  onChange,
}: {
  consent: ReplayConsent
  onChange: (value: 'yes' | 'no') => void
}) {
  const { t } = useTranslation()
  if (consent === 'no') return null

  const surface = {
    background: 'var(--panel)',
    color: 'var(--text)',
    border: '1px solid var(--panel-border)',
    boxShadow: 'var(--sh-lg)',
  }

  if (consent === 'yes') {
    return (
      <div className="fixed left-3 bottom-3 z-[70] flex items-center gap-2 rounded-full pl-3 pr-1 py-1 text-xs" style={surface}>
        <span>{t('share.consentOn')}</span>
        <button type="button" onClick={() => onChange('no')} className="px-2 py-1 rounded-full font-semibold underline">
          {t('share.consentStop')}
        </button>
      </div>
    )
  }

  const choice = { background: 'var(--input-bg)', color: 'var(--text)', border: '1px solid var(--text-muted)' }
  return (
    <div className="shrink-0 px-3 pb-3 pt-2" style={{ background: 'var(--bg)' }}>
      <section
        aria-label={t('share.consentTitle')}
        className="mx-auto max-w-xl rounded-2xl p-4"
        style={surface}
      >
        <p className="text-sm font-bold mb-1">{t('share.consentTitle')}</p>
        <p className="text-[13px] leading-snug mb-3" style={{ color: 'var(--text-muted)' }}>
          {t('share.consentBody')} <PrivacyLink />
        </p>
        <div className="flex gap-2">
          <button type="button" className={`${btn} flex-1`} style={choice} onClick={() => onChange('no')}>
            {t('share.consentNo')}
          </button>
          <button type="button" className={`${btn} flex-1`} style={choice} onClick={() => onChange('yes')}>
            {t('share.consentYes')}
          </button>
        </div>
      </section>
    </div>
  )
}
