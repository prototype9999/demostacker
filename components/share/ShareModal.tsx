'use client'

import { useEffect, useState } from 'react'
import type { User } from '@supabase/supabase-js'
import { useTranslation } from 'react-i18next'
import { supabase } from '@/lib/supabase'
import type { DemoEvent } from '@/lib/types'
import { createShare, shareLink, sendShareInvite, listShares, updateShareSnapshot } from '@/lib/studio/share-service'
import { listBrandProfiles } from '@/lib/studio/brand-service'
import { errorMessage } from '@/lib/studio/demo-service'
import type { Share } from '@/lib/studio/share-types'
import type { BrandProfile } from '@/lib/studio/brand-types'

export type ShareTarget =
  | { kind: 'demo'; demoId: string; title: string }
  | { kind: 'stack'; stack: DemoEvent; title: string }

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/**
 * Share modal for a demo or a stack. Two modes: a public link (Booth-style,
 * anyone with the URL) or email invitations (per-recipient tracked links sent
 * via Resend). Self-contained inline styling so it works both inside the
 * `.cs-app`-scoped content page and the Tailwind demos page.
 */
export default function ShareModal({
  target,
  user,
  onClose,
}: {
  target: ShareTarget
  user: User
  onClose: () => void
}) {
  const { t } = useTranslation()
  const [tab, setTab] = useState<'public' | 'invite'>('public')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [publicShare, setPublicShare] = useState<Share | null>(null)
  const [copied, setCopied] = useState(false)
  const [emailsRaw, setEmailsRaw] = useState('')
  const [sentCount, setSentCount] = useState<number | null>(null)
  const [brands, setBrands] = useState<BrandProfile[]>([])
  const [brandId, setBrandId] = useState<string>('')
  const [staleShareIds, setStaleShareIds] = useState<string[]>([])
  const [refreshed, setRefreshed] = useState(false)

  useEffect(() => {
    if (!supabase) return
    listBrandProfiles(supabase, user).then(setBrands).catch(() => setBrands([]))
    // For stacks, find existing active shares of this stack so their frozen
    // snapshot can be refreshed to the current content.
    if (target.kind === 'stack') {
      listShares(supabase, user)
        .then((all) =>
          setStaleShareIds(
            all
              .filter((s) => s.status === 'active' && s.target_kind === 'stack' && s.stack_snapshot?.id === target.stack.id)
              .map((s) => s.id),
          ),
        )
        .catch(() => setStaleShareIds([]))
    }
  }, [user, target])

  const refreshSnapshots = async () => {
    if (!supabase || target.kind !== 'stack') return
    const client = supabase
    const stack = target.stack
    setBusy(true)
    try {
      await Promise.all(staleShareIds.map((id) => updateShareSnapshot(client, id, stack)))
      setRefreshed(true)
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  const newShare = (audience: 'public' | 'invite') =>
    createShare(supabase!, user, {
      targetKind: target.kind,
      audience,
      title: target.title,
      demoId: target.kind === 'demo' ? target.demoId : undefined,
      stack: target.kind === 'stack' ? target.stack : undefined,
      brand: brands.find((b) => b.id === brandId) ?? null,
    })

  const createPublic = async () => {
    if (!supabase) return
    setBusy(true)
    setError(null)
    try {
      setPublicShare(await newShare('public'))
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  const copy = (token: string) => {
    navigator.clipboard.writeText(shareLink(token))
    setCopied(true)
    setTimeout(() => setCopied(false), 1500)
  }

  const sendInvites = async () => {
    if (!supabase) return
    const recipients = emailsRaw
      .split(/[\s,;]+/)
      .map((e) => e.trim())
      .filter((e) => EMAIL_RE.test(e))
      .map((email) => ({ email }))
    if (recipients.length === 0) {
      setError(t('share.noValidEmails'))
      return
    }
    setBusy(true)
    setError(null)
    try {
      const share = await newShare('invite')
      const sent = await sendShareInvite(supabase, share.id, recipients)
      setSentCount(sent)
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center p-4"
      style={{ background: 'rgba(6,10,18,0.6)', backdropFilter: 'blur(2px)' }}
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-2xl overflow-hidden"
        style={{ background: 'var(--surface)', color: 'var(--text)', boxShadow: '0 20px 60px rgba(0,0,0,0.45)' }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Head */}
        <div className="flex items-start justify-between px-5 pt-5">
          <div>
            <h2 className="text-lg font-bold">{t('share.modalTitle')}</h2>
            <p className="text-xs mt-0.5 truncate" style={{ color: 'var(--text-muted)' }}>{target.title}</p>
          </div>
          <button onClick={onClose} aria-label={t('share.close')} style={{ color: 'var(--text-muted)' }}>✕</button>
        </div>

        {/* Tabs */}
        <div className="flex gap-1 px-5 mt-4">
          {(['public', 'invite'] as const).map((mode) => (
            <button
              key={mode}
              onClick={() => { setTab(mode); setError(null) }}
              className="px-3 py-1.5 rounded-md text-sm font-medium"
              style={{
                background: tab === mode ? '#FA7A05' : 'transparent',
                color: tab === mode ? '#fff' : 'var(--text-muted)',
              }}
            >
              {mode === 'public' ? t('share.tabPublic') : t('share.tabInvite')}
            </button>
          ))}
        </div>

        <div className="px-5 py-4">
          {tab === 'public' ? (
            <>
              <p className="text-sm mb-3" style={{ color: 'var(--text-muted)' }}>{t('share.publicDesc')}</p>
              {publicShare ? (
                <div className="flex items-center gap-2">
                  <input
                    readOnly
                    value={shareLink(publicShare.share_token)}
                    className="flex-1 px-3 py-2 rounded-md text-xs outline-none"
                    style={{ background: 'var(--bg)', color: 'var(--text)', border: '1px solid var(--border)' }}
                    onFocus={(e) => e.currentTarget.select()}
                  />
                  <button
                    onClick={() => copy(publicShare.share_token)}
                    className="px-3 py-2 rounded-md text-xs font-semibold text-white shrink-0"
                    style={{ background: '#FA7A05' }}
                  >
                    {copied ? t('share.copied') : t('share.copy')}
                  </button>
                </div>
              ) : (
                <button
                  onClick={createPublic}
                  disabled={busy}
                  className="px-4 py-2 rounded-lg text-sm font-semibold text-white disabled:opacity-50"
                  style={{ background: '#FA7A05' }}
                >
                  {busy ? t('share.creating') : t('share.createLink')}
                </button>
              )}
            </>
          ) : (
            <>
              <p className="text-sm mb-2" style={{ color: 'var(--text-muted)' }}>{t('share.inviteDesc')}</p>
              {sentCount != null ? (
                <p className="text-sm font-medium" style={{ color: 'var(--green, #16a34a)' }}>
                  {t('share.invitesSent', { count: sentCount })}
                </p>
              ) : (
                <>
                  <textarea
                    value={emailsRaw}
                    onChange={(e) => setEmailsRaw(e.target.value)}
                    placeholder={t('share.emailsPlaceholder')}
                    rows={3}
                    className="w-full px-3 py-2 rounded-md text-sm outline-none resize-none mb-3"
                    style={{ background: 'var(--bg)', color: 'var(--text)', border: '1px solid var(--border)' }}
                  />
                  <button
                    onClick={sendInvites}
                    disabled={busy}
                    className="px-4 py-2 rounded-lg text-sm font-semibold text-white disabled:opacity-50"
                    style={{ background: '#FA7A05' }}
                  >
                    {busy ? t('share.sending') : t('share.sendInvites')}
                  </button>
                </>
              )}
            </>
          )}

          {error && <p className="text-xs mt-3" style={{ color: '#dc2626' }}>{error}</p>}

          {/* Brand profile picker — personalized landing page */}
          <div className="mt-5 pt-4" style={{ borderTop: '1px solid var(--border)' }}>
            <label className="text-xs font-semibold" style={{ color: 'var(--text-dim)' }}>{t('share.brandLabel')}</label>
            <select
              value={brandId}
              onChange={(e) => setBrandId(e.target.value)}
              className="w-full mt-1 px-3 py-2 rounded-md text-sm"
              style={{ background: 'var(--bg)', color: 'var(--text)', border: '1px solid var(--border)' }}
            >
              <option value="">{t('share.brandDefault')}</option>
              {brands.map((b) => (
                <option key={b.id} value={b.id}>{b.name}</option>
              ))}
            </select>
            {brands.length === 0 && (
              <p className="text-[11px] mt-1" style={{ color: 'var(--text-dim)' }}>{t('share.brandHint')}</p>
            )}
          </div>

          {/* Stack snapshot refresh — push current content to already-sent links */}
          {target.kind === 'stack' && staleShareIds.length > 0 && (
            <div className="mt-4 pt-4 flex items-center justify-between gap-3" style={{ borderTop: '1px solid var(--border)' }}>
              <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
                {t('share.refreshHint', { count: staleShareIds.length })}
              </span>
              <button
                onClick={refreshSnapshots}
                disabled={busy || refreshed}
                className="px-3 py-1.5 rounded-md text-xs font-medium shrink-0 disabled:opacity-50"
                style={{ background: 'var(--bg)', color: '#FA7A05', border: '1px solid var(--border)' }}
              >
                {refreshed ? t('share.refreshed') : t('share.refresh')}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
