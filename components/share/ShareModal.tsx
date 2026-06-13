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
import Modal from '@/components/ui/Modal'
import SegmentedNav from '@/components/ui/SegmentedNav'
import Select from '@/components/ui/Select'

export type ShareTarget =
  | { kind: 'demo'; demoId: string; title: string }
  | { kind: 'stack'; stack: DemoEvent; title: string }

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
// Radix Select forbids an empty-string item value, so the "no brand" option uses a sentinel.
const NO_BRAND = 'default'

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
  const [brandId, setBrandId] = useState<string>(NO_BRAND)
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

  const brandOptions = [
    { value: NO_BRAND, label: t('share.brandDefault') },
    ...brands.map((b) => ({ value: b.id, label: b.name })),
  ]

  return (
    <Modal open onClose={onClose} title={t('share.modalTitle')} subtitle={target.title}>
      {/* Mode tabs */}
      <SegmentedNav
        size="sm"
        activeKey={tab}
        items={[
          { key: 'public', label: t('share.tabPublic'), onSelect: () => { setTab('public'); setError(null) } },
          { key: 'invite', label: t('share.tabInvite'), onSelect: () => { setTab('invite'); setError(null) } },
        ]}
      />

      <div style={{ marginTop: 16 }}>
        {tab === 'public' ? (
          <>
            <p style={{ fontSize: 14, color: 'var(--text-muted)', margin: '0 0 12px' }}>{t('share.publicDesc')}</p>
            {publicShare ? (
              <div style={{ display: 'flex', gap: 8 }}>
                <input
                  readOnly
                  value={shareLink(publicShare.share_token)}
                  className="input"
                  style={{ flex: 1, fontSize: 12, fontFamily: 'JetBrains Mono, monospace' }}
                  onFocus={(e) => e.currentTarget.select()}
                />
                <button onClick={() => copy(publicShare.share_token)} className="btn btn-primary btn-sm" style={{ flexShrink: 0 }}>
                  {copied ? t('share.copied') : t('share.copy')}
                </button>
              </div>
            ) : (
              <button onClick={createPublic} disabled={busy} className="btn btn-primary">
                {busy ? t('share.creating') : t('share.createLink')}
              </button>
            )}
          </>
        ) : (
          <>
            <p style={{ fontSize: 14, color: 'var(--text-muted)', margin: '0 0 10px' }}>{t('share.inviteDesc')}</p>
            {sentCount != null ? (
              <p style={{ fontSize: 14, fontWeight: 600, color: 'var(--green)' }}>{t('share.invitesSent', { count: sentCount })}</p>
            ) : (
              <>
                <textarea
                  value={emailsRaw}
                  onChange={(e) => setEmailsRaw(e.target.value)}
                  placeholder={t('share.emailsPlaceholder')}
                  rows={3}
                  className="input"
                  style={{ resize: 'none', marginBottom: 12 }}
                />
                <button onClick={sendInvites} disabled={busy} className="btn btn-primary">
                  {busy ? t('share.sending') : t('share.sendInvites')}
                </button>
              </>
            )}
          </>
        )}

        {error && <p style={{ fontSize: 12, marginTop: 12, color: 'var(--rose)' }}>{error}</p>}

        {/* Brand profile picker — personalized landing page */}
        <div style={{ marginTop: 20, paddingTop: 16, borderTop: '1px solid var(--border)' }}>
          <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: 'var(--text-muted)', marginBottom: 6 }}>{t('share.brandLabel')}</label>
          <Select value={brandId} onValueChange={setBrandId} options={brandOptions} ariaLabel={t('share.brandLabel')} />
          {brands.length === 0 && <p style={{ fontSize: 11, marginTop: 6, color: 'var(--text-dim)' }}>{t('share.brandHint')}</p>}
        </div>

        {/* Stack snapshot refresh — push current content to already-sent links */}
        {target.kind === 'stack' && staleShareIds.length > 0 && (
          <div style={{ marginTop: 16, paddingTop: 16, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, borderTop: '1px solid var(--border)' }}>
            <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>{t('share.refreshHint', { count: staleShareIds.length })}</span>
            <button onClick={refreshSnapshots} disabled={busy || refreshed} className="btn btn-ghost btn-sm" style={{ flexShrink: 0 }}>
              {refreshed ? t('share.refreshed') : t('share.refresh')}
            </button>
          </div>
        )}
      </div>
    </Modal>
  )
}
