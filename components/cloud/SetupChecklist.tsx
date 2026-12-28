'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useTranslation } from 'react-i18next'
import { supabase } from '@/lib/supabase'
import { useOrg } from '@/lib/org-context'
import { isCloudEdition } from '@/lib/edition'

/** Set by AiSuggestButton after a successful run, so the checklist can tick it. */
export const AI_USED_KEY = 'demostacker_ai_used'

const dismissKey = (orgId: string) => `demostacker_setup_dismissed_${orgId}`

/**
 * Cloud onboarding: a dismissible "get set up" checklist on the Studio home for
 * the admin of a self-serve workspace (trial or Free). Each item ticks itself
 * from real data; the card disappears once everything is done or dismissed.
 */
export default function SetupChecklist({ demoCount, hubCount, ready }: { demoCount: number; hubCount: number; ready: boolean }) {
  const { t } = useTranslation()
  const { organization, plan, trialDaysLeft, canManageOrg, canCreate, hasFeature } = useOrg()
  const [members, setMembers] = useState<number | null>(null)
  const [dismissed, setDismissed] = useState(true)
  const [aiUsed, setAiUsed] = useState(false)

  const offline = !supabase
  const eligible = offline
    || (!isCloudEdition() && (canCreate || canManageOrg))
    || (isCloudEdition() && !!organization && canManageOrg && (plan === 'trial' || plan === 'free'))

  useEffect(() => {
    if (!eligible) return
    const key = organization?.id ?? 'local'
    setDismissed(localStorage.getItem(dismissKey(key)) === '1')
    setAiUsed(localStorage.getItem(AI_USED_KEY) === '1')
    if (!supabase) return
    supabase.rpc('list_org_members').then(({ data }) => setMembers(Array.isArray(data) ? data.length : null))
  }, [eligible, organization])

  if (!eligible || dismissed || !ready) return null

  const aiAvailable = hasFeature('aiAssist')
  const items = [
    { key: 'demo', done: demoCount > 0, href: '/studio/record' },
    ...(aiAvailable ? [{ key: 'ai', done: aiUsed, href: demoCount > 0 ? '/studio/demos' : '/studio/record' }] : []),
    { key: 'hub', done: hubCount > 0, href: '/studio/content' },
    ...(canManageOrg ? [{ key: 'invite', done: (members ?? 0) > 1, href: '/org-admin/?tab=members' }] : []),
  ]
  const doneCount = items.filter((i) => i.done).length
  if (doneCount === items.length) return null

  const dismiss = () => {
    localStorage.setItem(dismissKey(organization?.id ?? 'local'), '1')
    setDismissed(true)
  }

  return (
    <section style={{ padding: '20px 24px', background: 'var(--panel)', border: '1px solid var(--border)', borderRadius: 'var(--r-xl)', boxShadow: 'var(--sh-sm)' }} aria-labelledby="setup-checklist-title">
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 16 }}>
        <div>
          <h2 id="setup-checklist-title" style={{ margin: 0, fontSize: 17, fontWeight: 800 }}>{t('onboarding.checklist.title')}</h2>
          <p style={{ margin: '4px 0 0', fontSize: 13.5, color: 'var(--text-muted)' }}>
            {t('onboarding.checklist.progress', { done: doneCount, total: items.length })}
            {plan === 'trial' && <> · {t('onboarding.checklist.trialLeft', { count: trialDaysLeft })}</>}
          </p>
        </div>
        <div style={{ display: 'flex', gap: 8, flexShrink: 0 }}>
          {isCloudEdition() && <Link href="/checkout/" className="btn btn-soft btn-sm">{t('plan.upgrade')}</Link>}
          <button type="button" className="btn btn-ghost btn-sm" onClick={dismiss}>{t('onboarding.checklist.dismiss')}</button>
        </div>
      </div>

      <div style={{ height: 6, borderRadius: 999, background: 'var(--surface)', margin: '14px 0 6px', overflow: 'hidden' }} aria-hidden>
        <div style={{ height: '100%', width: `${(doneCount / items.length) * 100}%`, background: 'var(--primary)', borderRadius: 999 }} />
      </div>

      <ol style={{ listStyle: 'none', margin: 0, padding: 0 }}>
        {items.map((item) => (
          <li key={item.key} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 0', borderTop: '1px solid var(--border)' }}>
            <span
              aria-hidden
              style={{
                width: 20, height: 20, borderRadius: 999, flexShrink: 0, display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
                background: item.done ? 'var(--green)' : 'transparent',
                border: item.done ? 'none' : '1.5px solid var(--border)',
                color: '#fff',
              }}
            >
              {item.done && (
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="m5 12 5 5L20 7" /></svg>
              )}
            </span>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 14, fontWeight: 600, textDecoration: item.done ? 'line-through' : undefined, color: item.done ? 'var(--text-muted)' : 'var(--text)' }}>
                {t(`onboarding.checklist.items.${item.key}.title`)}
                <span className="sr-only"> — {item.done ? t('onboarding.checklist.done') : t('onboarding.checklist.todo')}</span>
              </div>
              {!item.done && <div style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>{t(`onboarding.checklist.items.${item.key}.body`)}</div>}
            </div>
            {!item.done && (
              <Link href={item.href} className="btn btn-ghost btn-sm">{t(`onboarding.checklist.items.${item.key}.cta`)}</Link>
            )}
          </li>
        ))}
      </ol>
    </section>
  )
}
