'use client'

import { useState } from 'react'
import Image from 'next/image'
import { useTranslation } from 'react-i18next'
import type { ResolvedShare } from '@/lib/studio/share-types'

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/**
 * Lightweight welcome / email-gate shown before a shared demo or stack. Captures
 * the viewer's email (no verification — just identity for tracking). For invite
 * links the email is pre-filled from the recipient row; for public links it is
 * optional and the viewer may continue without one.
 */
export default function ShareWelcome({
  resolved,
  onContinue,
}: {
  resolved: ResolvedShare
  onContinue: (email: string | null) => void
}) {
  const { t } = useTranslation()
  // Invite links and require-email public links both gate on a valid email.
  const emailRequired = resolved.share.audience === 'invite' || !!resolved.share.require_email
  const brand = resolved.share.brand_snapshot
  const primary = brand?.primary_color || '#FA7A05'
  const [email, setEmail] = useState(resolved.recipient?.email ?? '')
  const [touched, setTouched] = useState(false)

  const valid = EMAIL_RE.test(email.trim())
  const canContinue = emailRequired ? valid : true

  const submit = () => {
    setTouched(true)
    if (emailRequired && !valid) return
    onContinue(valid ? email.trim() : null)
  }

  return (
    <div
      className="flex flex-col items-center justify-center h-screen px-6"
      style={{ background: 'var(--bg)', color: 'var(--text)' }}
    >
      <div
        className="w-full max-w-md rounded-2xl p-8 text-center"
        style={{ background: 'var(--panel)', border: '1px solid var(--panel-border)', boxShadow: 'var(--sh-lg)' }}
      >
        <Image src={brand?.logo_url || '/favicon.png'} alt="" width={44} height={44} style={{ borderRadius: 10, margin: '0 auto 18px', objectFit: 'contain' }} />
        <h1 className="text-xl font-bold mb-1">{brand?.welcome_headline || resolved.share.title}</h1>
        <p className="text-sm mb-6" style={{ color: 'var(--text-muted)' }}>
          {brand?.welcome_body || (emailRequired ? t('share.welcomeInviteSub') : t('share.welcomePublicSub'))}
        </p>

        <label className="block text-left text-xs font-semibold mb-1" style={{ color: 'var(--text-muted)' }}>
          {t('share.emailLabel')}
        </label>
        <input
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') submit() }}
          placeholder={t('share.emailPlaceholder')}
          className="w-full px-3 py-2.5 rounded-lg text-sm mb-1 outline-none"
          style={{ background: 'var(--input-bg)', color: 'var(--text)', border: '1px solid var(--border)' }}
        />
        {touched && emailRequired && !valid && (
          <p className="text-left text-xs mb-2" style={{ color: '#dc2626' }}>{t('share.emailInvalid')}</p>
        )}

        <button
          onClick={submit}
          disabled={!canContinue}
          className="w-full mt-3 px-4 py-2.5 rounded-lg text-sm font-semibold text-white disabled:opacity-50"
          style={{ background: primary }}
        >
          {brand?.cta_label || t('share.continue')}
        </button>

        {!emailRequired && (
          <button
            onClick={() => onContinue(null)}
            className="w-full mt-2 text-xs"
            style={{ color: 'var(--text-dim)' }}
          >
            {t('share.skipEmail')}
          </button>
        )}

        <p className="text-[11px] mt-5" style={{ color: 'var(--text-dim)' }}>{t('share.privacyNote')}</p>
      </div>
    </div>
  )
}
