'use client'

import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { HubIcons as I } from './hub-icons'

export const IDLE_RESET_SECONDS = 120

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

function formatClock(total: number): string {
  const m = Math.floor(total / 60)
  const s = total % 60
  return `${m}:${s.toString().padStart(2, '0')}`
}

/**
 * Booth-mode idle countdown: ticks down every second, resets on any pointer /
 * key activity inside `rootRef`, and fires `onExpire` at zero (the player
 * resets to its welcome state). Returns the remaining seconds for the ribbon.
 */
export function useIdleCountdown(
  active: boolean,
  rootRef: React.RefObject<HTMLElement | null>,
  onExpire: () => void,
): number {
  const [left, setLeft] = useState(IDLE_RESET_SECONDS)
  const expireRef = useRef(onExpire)
  expireRef.current = onExpire

  useEffect(() => {
    if (!active) return
    setLeft(IDLE_RESET_SECONDS)
    const root = rootRef.current ?? document
    const reset = () => setLeft(IDLE_RESET_SECONDS)
    const tick = setInterval(() => {
      setLeft((prev) => {
        if (prev <= 1) {
          expireRef.current()
          return IDLE_RESET_SECONDS
        }
        return prev - 1
      })
    }, 1000)
    root.addEventListener('pointerdown', reset)
    root.addEventListener('keydown', reset)
    return () => {
      clearInterval(tick)
      root.removeEventListener('pointerdown', reset)
      root.removeEventListener('keydown', reset)
    }
  }, [active, rootRef])

  return left
}

/** The booth welcome ribbon with the live idle-reset countdown. */
export function BoothRibbon({ secondsLeft }: { secondsLeft: number }) {
  const { t } = useTranslation()
  return (
    <div className="svribbon">
      {t('contentHub.booth.welcome')}
      <span className="svidle">
        <span className="rdot" />
        {t('contentHub.booth.idleReset', { time: formatClock(secondsLeft) })}
      </span>
    </div>
  )
}

/**
 * The booth lead-capture bar ("Want this sent to you?"). `onCapture` resolves
 * 'ok' when the lead was recorded (public share) or 'preview' in the studio
 * preview, which shows an honest preview-only notice instead.
 */
export function LeadCaptureBar({
  onCapture,
}: {
  onCapture: (email: string) => Promise<'ok' | 'preview'>
}) {
  const { t } = useTranslation()
  const [email, setEmail] = useState('')
  const [state, setState] = useState<'idle' | 'busy' | 'ok' | 'preview'>('idle')

  const submit = async () => {
    const value = email.trim()
    if (!EMAIL_RE.test(value) || state === 'busy') return
    setState('busy')
    try {
      const result = await onCapture(value)
      setState(result)
    } catch {
      setState('idle')
    }
  }

  if (state === 'ok' || state === 'preview') {
    return (
      <div className="svcapture">
        <span className="lbl">
          {state === 'ok' ? t('contentHub.booth.leadThanks', { email: email.trim() }) : t('contentHub.booth.previewOnly')}
        </span>
        <div className="f1" />
        <span className="svpw">{t('contentHub.player.poweredBy')}</span>
      </div>
    )
  }

  return (
    <div className="svcapture">
      <span className="lbl">{t('contentHub.booth.wantThis')}</span>
      <span className="fld">
        {I.mail()}
        <input
          type="email"
          value={email}
          placeholder={t('contentHub.booth.emailPlaceholder')}
          onChange={(e) => setEmail(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') submit() }}
        />
      </span>
      <button className="svbtn primary" disabled={state === 'busy' || !EMAIL_RE.test(email.trim())} onClick={submit}>
        {t('contentHub.booth.emailMe')}
      </button>
      <div className="f1" />
      <span className="svpw">{t('contentHub.player.poweredBy')}</span>
    </div>
  )
}
