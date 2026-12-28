'use client'

import { useState } from 'react'
import Image from 'next/image'
import { useTranslation } from 'react-i18next'
import PrivacyLink from '@/components/PrivacyLink'
import { emailMatchesDomains } from '@/lib/studio/share-service'
import type { ResolvedShare, ShareGateMode } from '@/lib/studio/share-types'

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/** The gate the share asks for. Invite links always confirm the recipient's email. */
export function shareGateMode(resolved: ResolvedShare): ShareGateMode {
  if (resolved.share.audience === 'invite') return 'email'
  return resolved.share.gate_mode ?? (resolved.share.require_email ? 'email' : 'none')
}

/**
 * Welcome / lead gate shown before a shared demo, stack or hub — only when the
 * owner asks for viewer details (gate_mode 'email' or 'name_email') or on
 * invite links. Ungated public links skip this screen entirely (/s
 * auto-continues), so every field shown here is required.
 */
export default function ShareWelcome({
  resolved,
  onContinue,
}: {
  resolved: ResolvedShare
  onContinue: (email: string | null, name?: string | null) => void
}) {
  const { t } = useTranslation()
  const mode = shareGateMode(resolved)
  const wantsName = mode === 'name_email'
  const brand = resolved.share.brand_snapshot
  const primary = brand?.primary_color || '#FA7A05'
  const [email, setEmail] = useState(resolved.recipient?.email ?? '')
  const [name, setName] = useState(resolved.recipient?.name ?? '')
  const [touched, setTouched] = useState(false)

  const emailValid = EMAIL_RE.test(email.trim())
  const domains = resolved.share.allowed_email_domains ?? null
  // The owner's domain passes too, but only the typed list is ever displayed.
  const ownerDomain = resolved.share.owner_email_domain
  const allowList = domains?.length ? [...domains, ...(ownerDomain ? [ownerDomain] : [])] : domains
  const emailAllowed = emailMatchesDomains(email.trim(), allowList)
  const nameValid = !wantsName || name.trim().length > 1
  const canContinue = emailValid && emailAllowed && nameValid

  const submit = () => {
    setTouched(true)
    if (!canContinue) return
    onContinue(email.trim(), wantsName ? name.trim() : null)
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
          {brand?.welcome_body || t('share.welcomeInviteSub')}
        </p>

        {wantsName && (
          <>
            <label className="block text-left text-xs font-semibold mb-1" style={{ color: 'var(--text-muted)' }}>
              {t('share.nameLabel')}
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') submit() }}
              placeholder={t('share.namePlaceholder')}
              className="w-full px-3 py-2.5 rounded-lg text-sm mb-1 outline-none"
              style={{ background: 'var(--input-bg)', color: 'var(--text)', border: '1px solid var(--border)' }}
            />
            {touched && !nameValid && (
              <p className="text-left text-xs mb-2" style={{ color: '#dc2626' }}>{t('share.nameInvalid')}</p>
            )}
          </>
        )}

        <label className="block text-left text-xs font-semibold mb-1 mt-2" style={{ color: 'var(--text-muted)' }}>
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
        {touched && !emailValid && (
          <p className="text-left text-xs mb-2" style={{ color: '#dc2626' }}>{t('share.emailInvalid')}</p>
        )}
        {/* Not gated on `touched`: Continue is disabled, so this is the only feedback path. */}
        {emailValid && !emailAllowed && (
          <p className="text-left text-xs mb-2" style={{ color: '#dc2626' }}>
            {t('share.emailDomainInvalid', { domains: (domains ?? []).map((d) => `@${d}`).join(', ') })}
          </p>
        )}

        <button
          onClick={submit}
          disabled={!canContinue}
          className="w-full mt-3 px-4 py-2.5 rounded-lg text-sm font-semibold text-white disabled:opacity-50"
          style={{ background: primary }}
        >
          {brand?.cta_label || t('share.continue')}
        </button>

        <p className="text-xs leading-relaxed mt-5" style={{ color: 'var(--text-muted)' }}>{t('share.privacyNote')} <PrivacyLink /></p>
      </div>
    </div>
  )
}
