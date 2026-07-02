'use client'

import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { supabase } from '@/lib/supabase'
import Select from '@/components/ui/Select'
import Menu from '@/components/ui/Menu'
import Modal from '@/components/ui/Modal'
import {
  setUserRole, setUserDisabled, inviteUser, sendPasswordReset, setTempPassword,
  type OrgMemberFull,
} from '@/lib/studio/org-admin-service'
import type { ProfileRole } from '@/lib/org-types'
import { Card, CardHead, StatusPill } from './ui'

function initialsFrom(value: string): string {
  const parts = value.trim().split(/[\s@.]+/).filter(Boolean)
  return ((parts[0]?.[0] ?? '') + (parts[1]?.[0] ?? '')).toUpperCase() || 'U'
}

// A strong, human-relayable temporary password (mixed case, digits, symbols).
function generatePassword(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789!@#$%*?'
  const values = new Uint32Array(16)
  crypto.getRandomValues(values)
  return Array.from(values, (v) => alphabet[v % alphabet.length]).join('')
}

const PeopleIcon = (
  <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M16 19v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="3" /><path d="M22 19v-2a4 4 0 0 0-3-3.87M16 4.13A4 4 0 0 1 16 11.5" /></svg>
)

// MEMBERS tab — the real, backend-wired roster (list / search / role / enable-disable
// / invite). Mutations route through the SECURITY DEFINER RPCs + invite-user edge
// function (org-admin-service); the optimistic UI mirrors the previous page.
export default function MembersTab({
  members, selfId, onRefresh, onMutate, flash, orgName,
}: {
  members: OrgMemberFull[]
  selfId: string | null
  onRefresh: () => void
  /** Apply an optimistic patch to a member (and revert via onRefresh on error). */
  onMutate: (id: string, patch: Partial<OrgMemberFull>) => void
  flash: (msg: string) => void
  orgName: string | null
}) {
  const { t } = useTranslation()
  const [query, setQuery] = useState('')
  const [inviteOpen, setInviteOpen] = useState(false)
  const [inviteEmail, setInviteEmail] = useState('')
  const [inviting, setInviting] = useState(false)
  const [tempPwUser, setTempPwUser] = useState<OrgMemberFull | null>(null)
  const [tempPwValue, setTempPwValue] = useState('')
  const [tempPwSetting, setTempPwSetting] = useState(false)
  const [copied, setCopied] = useState(false)

  const roleOptions = [
    { value: 'viewer', label: t('orgManage.roleViewer') },
    { value: 'creator', label: t('orgManage.roleCreator') },
    { value: 'admin', label: t('orgManage.roleAdmin') },
  ]

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return members
    return members.filter((m) =>
      (m.full_name ?? '').toLowerCase().includes(q) || m.email.toLowerCase().includes(q))
  }, [members, query])

  const fmtJoined = (iso?: string) => {
    if (!iso) return '—'
    const d = new Date(iso)
    if (Number.isNaN(d.getTime())) return '—'
    return new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', year: 'numeric' }).format(d)
  }

  const handleRole = async (userId: string, role: ProfileRole) => {
    if (!supabase) return
    onMutate(userId, { role }) // optimistic
    try {
      await setUserRole(supabase, userId, role)
      flash(t('orgManage.roleChanged'))
    } catch (err) {
      onRefresh()
      flash(err instanceof Error ? err.message : 'Error')
    }
  }

  const handleToggleDisabled = async (user: OrgMemberFull) => {
    if (!supabase) return
    const next = !user.disabled
    const name = user.full_name || user.email
    if (next && !confirm(t('orgManage.confirmDisable', { name }))) return
    try {
      await setUserDisabled(supabase, user.id, next)
      flash(next ? t('orgManage.disabledToast') : t('orgManage.enabledToast'))
      onRefresh()
    } catch (err) {
      flash(err instanceof Error ? err.message : 'Error')
    }
  }

  const handleInvite = async () => {
    if (!supabase || !inviteEmail.trim()) return
    setInviting(true)
    try {
      await inviteUser(supabase, inviteEmail.trim())
      setInviteOpen(false)
      setInviteEmail('')
      flash(t('orgManage.inviteSent'))
      onRefresh()
    } catch (err) {
      flash(err instanceof Error ? err.message : t('orgManage.inviteError'))
    } finally {
      setInviting(false)
    }
  }

  const handleSendReset = async (user: OrgMemberFull) => {
    if (!supabase) return
    const name = user.full_name || user.email
    if (!confirm(t('orgManage.sendResetConfirm', { name }))) return
    try {
      await sendPasswordReset(supabase, user.id)
      flash(t('orgManage.resetSentToast'))
    } catch (err) {
      flash(err instanceof Error ? err.message : 'Error')
    }
  }

  const openTempPw = (user: OrgMemberFull) => {
    setTempPwUser(user)
    setTempPwValue(generatePassword())
    setCopied(false)
  }

  const closeTempPw = () => {
    setTempPwUser(null)
    setTempPwValue('')
    setCopied(false)
  }

  const copyTempPw = async () => {
    try {
      await navigator.clipboard.writeText(tempPwValue)
      setCopied(true)
      setTimeout(() => setCopied(false), 1500)
    } catch { /* clipboard unavailable — admin can select manually */ }
  }

  const handleSetTempPw = async () => {
    if (!supabase || !tempPwUser) return
    if (tempPwValue.length < 8) { flash(t('orgManage.tempPwTooShort')); return }
    setTempPwSetting(true)
    try {
      await setTempPassword(supabase, tempPwUser.id, tempPwValue)
      flash(t('orgManage.tempPwSuccess'))
      closeTempPw()
    } catch (err) {
      flash(err instanceof Error ? err.message : 'Error')
    } finally {
      setTempPwSetting(false)
    }
  }

  return (
    <Card style={{ overflow: 'hidden' }}>
      <CardHead
        icon={PeopleIcon}
        title={
          <>
            {t('orgManage.membersTitle')}
            <span className="count-pill">{members.length}</span>
          </>
        }
        desc={orgName ? t('orgManage.membersDescOrg', { org: orgName }) : t('orgManage.membersDesc')}
        right={
          <>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, background: 'var(--input-bg)', border: '1px solid var(--border)', borderRadius: 'var(--r-md)', padding: '8px 12px', minWidth: 210 }}>
              <span style={{ color: 'var(--text-dim)', display: 'inline-flex' }}>
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="11" cy="11" r="7" /><path d="m20 20-3-3" /></svg>
              </span>
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t('orgManage.searchMembers')}
                style={{ border: 'none', background: 'none', outline: 'none', fontSize: 13.5, color: 'var(--text)', width: '100%' }}
              />
            </div>
            <button className="btn btn-primary btn-sm" type="button" onClick={() => setInviteOpen(true)}>
              {t('orgManage.inviteMember')}
            </button>
          </>
        }
      />

      {/* Column header */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 14, padding: '11px 24px', borderTop: '1px solid var(--border)', fontSize: 11, fontWeight: 800, letterSpacing: '0.06em', textTransform: 'uppercase', color: 'var(--text-dim)' }}>
        <div style={{ flex: 1 }}>{t('orgManage.colMember')}</div>
        <div style={{ width: 150 }}>{t('orgManage.colRole')}</div>
        <div style={{ width: 104 }}>{t('orgManage.colStatus')}</div>
        <div style={{ width: 110 }}>{t('orgManage.colJoined')}</div>
        <div style={{ width: 30 }} />
      </div>

      {filtered.length === 0 ? (
        <div style={{ padding: '20px 24px', color: 'var(--text-muted)', fontSize: 14, borderTop: '1px solid var(--border)' }}>
          {query ? t('orgManage.noMatches') : t('orgManage.noUsers')}
        </div>
      ) : (
        filtered.map((m) => {
          const isSelf = m.id === selfId
          const label = m.full_name || m.email
          return (
            <div key={m.id} style={{ display: 'flex', alignItems: 'center', gap: 14, padding: '13px 24px', borderTop: '1px solid var(--border)', opacity: m.disabled ? 0.6 : 1 }}>
              <span className="avatar" style={{ width: 34, height: 34 }}>{initialsFrom(label)}</span>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--text)', display: 'flex', alignItems: 'center', gap: 6 }}>
                  {label}
                  {isSelf && <span style={{ fontSize: 10.5, fontWeight: 700, color: 'var(--primary-ink)', background: 'var(--primary-soft)', borderRadius: 'var(--r-pill)', padding: '1px 7px' }}>{t('orgManage.selfBadge')}</span>}
                </div>
                <div style={{ fontSize: 12.5, color: 'var(--text-muted)', marginTop: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{m.email}</div>
              </div>
              <div style={{ width: 150 }}>
                <Select
                  value={m.role}
                  onValueChange={(v) => handleRole(m.id, v as ProfileRole)}
                  options={roleOptions}
                  disabled={isSelf || m.disabled}
                  ariaLabel={t('orgManage.changeRole')}
                />
              </div>
              <div style={{ width: 104 }}>
                {m.disabled
                  ? <StatusPill tone="rose">{t('orgManage.statusDisabled')}</StatusPill>
                  : <StatusPill tone="green">{t('orgManage.statusActive')}</StatusPill>}
              </div>
              <div style={{ width: 110, fontSize: 13, color: 'var(--text-muted)' }}>{fmtJoined(m.created_at)}</div>
              <div style={{ width: 30, display: 'flex', justifyContent: 'flex-end' }}>
                <Menu
                  trigger={
                    <button aria-label={t('orgManage.colActions')} style={{ display: 'grid', placeItems: 'center', width: 30, height: 30, borderRadius: 8, border: 'none', background: 'transparent', color: 'var(--text-dim)', cursor: 'pointer' }}>
                      <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><circle cx="5" cy="12" r="1.6" /><circle cx="12" cy="12" r="1.6" /><circle cx="19" cy="12" r="1.6" /></svg>
                    </button>
                  }
                  items={[
                    {
                      label: t('orgManage.sendReset'),
                      disabled: isSelf,
                      onSelect: () => handleSendReset(m),
                    },
                    {
                      label: t('orgManage.setTempPassword'),
                      disabled: isSelf,
                      onSelect: () => openTempPw(m),
                    },
                    {
                      label: m.disabled ? t('orgManage.enableUser') : t('orgManage.disableUser'),
                      danger: !m.disabled,
                      disabled: isSelf,
                      onSelect: () => handleToggleDisabled(m),
                    },
                  ]}
                />
              </div>
            </div>
          )
        })
      )}

      <Modal
        open={inviteOpen}
        onClose={() => setInviteOpen(false)}
        title={t('orgManage.inviteTitle')}
        subtitle={t('orgManage.inviteCodeNote')}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <input
            className="input"
            type="email"
            value={inviteEmail}
            onChange={(e) => setInviteEmail(e.target.value)}
            placeholder={t('orgManage.inviteEmail')}
            autoFocus
            onKeyDown={(e) => { if (e.key === 'Enter') handleInvite() }}
          />
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button className="btn btn-ghost btn-sm" type="button" onClick={() => setInviteOpen(false)}>
              {t('orgManage.inviteCancel')}
            </button>
            <button className="btn btn-primary btn-sm" type="button" onClick={handleInvite} disabled={inviting || !inviteEmail.trim()}>
              {t('orgManage.inviteSend')}
            </button>
          </div>
        </div>
      </Modal>

      <Modal
        open={!!tempPwUser}
        onClose={closeTempPw}
        title={t('orgManage.tempPwTitle')}
        subtitle={tempPwUser ? t('orgManage.tempPwSubtitle', { name: tempPwUser.full_name || tempPwUser.email }) : undefined}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <label style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-dim)' }}>{t('orgManage.tempPwLabel')}</label>
          <div style={{ display: 'flex', gap: 8 }}>
            <input
              className="input"
              type="text"
              value={tempPwValue}
              onChange={(e) => { setTempPwValue(e.target.value); setCopied(false) }}
              autoFocus
              spellCheck={false}
              style={{ flex: 1, fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace' }}
            />
            <button className="btn btn-ghost btn-sm" type="button" onClick={() => { setTempPwValue(generatePassword()); setCopied(false) }}>
              {t('orgManage.tempPwGenerate')}
            </button>
            <button className="btn btn-ghost btn-sm" type="button" onClick={copyTempPw}>
              {copied ? t('orgManage.tempPwCopied') : t('orgManage.tempPwCopy')}
            </button>
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button className="btn btn-ghost btn-sm" type="button" onClick={closeTempPw}>
              {t('orgManage.inviteCancel')}
            </button>
            <button className="btn btn-primary btn-sm" type="button" onClick={handleSetTempPw} disabled={tempPwSetting || tempPwValue.length < 8}>
              {t('orgManage.tempPwSet')}
            </button>
          </div>
        </div>
      </Modal>
    </Card>
  )
}
