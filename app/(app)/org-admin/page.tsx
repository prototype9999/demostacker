'use client'

import { useCallback, useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { useTranslation } from 'react-i18next'
import { supabase } from '@/lib/supabase'
import { useOrg } from '@/lib/org-context'
import Select from '@/components/ui/Select'
import Menu from '@/components/ui/Menu'
import Modal from '@/components/ui/Modal'
import {
  listOrgUsers, setUserRole, setUserDisabled, inviteUser, type OrgMemberFull,
} from '@/lib/studio/org-admin-service'
import type { ProfileRole } from '@/lib/org-types'

function initialsFrom(value: string): string {
  const parts = value.trim().split(/[\s@.]+/).filter(Boolean)
  return ((parts[0]?.[0] ?? '') + (parts[1]?.[0] ?? '')).toUpperCase() || 'U'
}

// Org Admin: an organization admin (or the platform owner) manages the people in
// their own organization — changing tiers, inviting, and removing users. Access
// control is enforced by RLS + the SECURITY DEFINER RPCs / invite-user edge
// function; the canManageOrg gate here is purely UX (others are redirected away).
export default function OrgAdminPage() {
  const { t } = useTranslation()
  const router = useRouter()
  const { canManageOrg, loading: orgLoading, organization } = useOrg()

  const [users, setUsers] = useState<OrgMemberFull[]>([])
  const [selfId, setSelfId] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [status, setStatus] = useState<string | null>(null)

  const [inviteOpen, setInviteOpen] = useState(false)
  const [inviteEmail, setInviteEmail] = useState('')
  const [inviting, setInviting] = useState(false)

  const refresh = useCallback(async () => {
    if (!supabase) { setLoading(false); return }
    setLoading(true)
    try {
      const list = await listOrgUsers(supabase)
      setUsers(list)
    } catch (err) {
      setStatus(err instanceof Error ? err.message : 'Failed to load')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (orgLoading) return
    if (!canManageOrg) { router.replace('/studio/demos'); return }
    supabase?.auth.getUser().then(({ data }) => setSelfId(data.user?.id ?? null))
    refresh()
  }, [orgLoading, canManageOrg, router, refresh])

  const flash = (msg: string) => { setStatus(msg); setTimeout(() => setStatus(null), 2500) }

  const handleRole = async (userId: string, role: ProfileRole) => {
    if (!supabase) return
    const prev = users
    setUsers((u) => u.map((m) => (m.id === userId ? { ...m, role } : m))) // optimistic
    try {
      await setUserRole(supabase, userId, role)
      flash(t('orgManage.roleChanged'))
    } catch (err) {
      setUsers(prev)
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
      refresh()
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
    } catch (err) {
      flash(err instanceof Error ? err.message : t('orgManage.inviteError'))
    } finally {
      setInviting(false)
    }
  }

  const roleOptions = [
    { value: 'viewer', label: t('orgManage.roleViewer') },
    { value: 'creator', label: t('orgManage.roleCreator') },
    { value: 'admin', label: t('orgManage.roleAdmin') },
  ]

  if (orgLoading || loading) {
    return <div style={center}>{t('common.loading')}</div>
  }
  if (!canManageOrg) return null
  if (!supabase) {
    return <div style={center}>{t('orgManage.offline')}</div>
  }

  return (
    <div className="cs-app" style={{ maxWidth: 880, margin: '0 auto', padding: '28px 20px 60px', color: 'var(--text)' }}>
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12, marginBottom: 24 }}>
        <div>
          <h1 style={{ fontSize: 24, fontWeight: 800, marginBottom: 4 }}>{t('orgManage.usersTitle')}</h1>
          <p style={{ color: 'var(--text-muted)', fontSize: 14 }}>
            {organization?.name
              ? t('orgManage.usersSubtitleOrg', { org: organization.name })
              : t('orgManage.usersSubtitle')}
          </p>
        </div>
        <button style={primaryBtn} type="button" onClick={() => setInviteOpen(true)}>
          {t('orgManage.invite')}
        </button>
      </div>

      {status && <div style={{ ...card, marginBottom: 16 }}>{status}</div>}

      <div style={card}>
        {users.length === 0 ? (
          <p style={{ color: 'var(--text-muted)', fontSize: 14, padding: 8 }}>{t('orgManage.noUsers')}</p>
        ) : (
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13.5 }}>
            <thead>
              <tr style={{ textAlign: 'left', color: 'var(--text-muted)' }}>
                <th style={th}>{t('orgManage.colUser')}</th>
                <th style={th}>{t('orgManage.colRole')}</th>
                <th style={{ ...th, width: 60, textAlign: 'right' }}>{t('orgManage.colActions')}</th>
              </tr>
            </thead>
            <tbody>
              {users.map((u) => {
                const isSelf = u.id === selfId
                const label = u.full_name || u.email
                return (
                  <tr key={u.id} style={{ borderTop: '1px solid var(--border)', opacity: u.disabled ? 0.55 : 1 }}>
                    <td style={td}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        <span style={avatar}>{initialsFrom(label)}</span>
                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontWeight: 600, display: 'flex', alignItems: 'center', gap: 6 }}>
                            {label}
                            {isSelf && <span style={selfPill}>{t('orgManage.selfBadge')}</span>}
                            {u.disabled && <span style={disabledPill}>{t('orgManage.disabledBadge')}</span>}
                          </div>
                          {u.full_name && (
                            <div style={{ color: 'var(--text-muted)', fontSize: 12.5 }}>{u.email}</div>
                          )}
                        </div>
                      </div>
                    </td>
                    <td style={{ ...td, width: 170 }}>
                      <Select
                        value={u.role}
                        onValueChange={(v) => handleRole(u.id, v as ProfileRole)}
                        options={roleOptions}
                        disabled={isSelf || u.disabled}
                        ariaLabel={t('orgManage.changeRole')}
                      />
                    </td>
                    <td style={{ ...td, textAlign: 'right' }}>
                      <Menu
                        trigger={<button style={iconBtn} aria-label={t('orgManage.colActions')}>⋯</button>}
                        items={[{
                          label: u.disabled ? t('orgManage.enableUser') : t('orgManage.disableUser'),
                          danger: !u.disabled,
                          disabled: isSelf,
                          onSelect: () => handleToggleDisabled(u),
                        }]}
                      />
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        )}
      </div>

      <Modal
        open={inviteOpen}
        onClose={() => setInviteOpen(false)}
        title={t('orgManage.inviteTitle')}
        subtitle={t('orgManage.inviteCodeNote')}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <input
            style={input}
            type="email"
            value={inviteEmail}
            onChange={(e) => setInviteEmail(e.target.value)}
            placeholder={t('orgManage.inviteEmail')}
            autoFocus
            onKeyDown={(e) => { if (e.key === 'Enter') handleInvite() }}
          />
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button style={ghostBtn} type="button" onClick={() => setInviteOpen(false)}>
              {t('orgManage.inviteCancel')}
            </button>
            <button style={primaryBtn} type="button" onClick={handleInvite} disabled={inviting || !inviteEmail.trim()}>
              {t('orgManage.inviteSend')}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  )
}

const center: React.CSSProperties = {
  height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center',
  color: 'var(--text-muted)', fontSize: 14,
}
const card: React.CSSProperties = {
  background: 'var(--bg)', border: '1px solid var(--border)', borderRadius: 12, padding: 18,
}
const input: React.CSSProperties = {
  border: '1.5px solid var(--border)', background: 'var(--input-bg)', color: 'var(--text)',
  borderRadius: 8, padding: '10px 12px', fontSize: 14, outline: 'none', width: '100%',
}
const th: React.CSSProperties = { padding: '6px 8px', fontWeight: 600 }
const td: React.CSSProperties = { padding: '10px 8px', verticalAlign: 'middle' }
const primaryBtn: React.CSSProperties = {
  background: '#FA7A05', color: '#fff', border: 'none', borderRadius: 8,
  padding: '9px 16px', fontWeight: 700, fontSize: 13, cursor: 'pointer',
}
const ghostBtn: React.CSSProperties = {
  background: 'transparent', color: 'var(--text-muted)', border: '1.5px solid var(--border)',
  borderRadius: 8, padding: '9px 14px', fontWeight: 600, fontSize: 13, cursor: 'pointer',
}
const iconBtn: React.CSSProperties = {
  background: 'transparent', color: 'var(--text-muted)', border: 'none',
  borderRadius: 8, padding: '4px 10px', fontWeight: 700, fontSize: 18, cursor: 'pointer', lineHeight: 1,
}
const avatar: React.CSSProperties = {
  display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
  width: 30, height: 30, borderRadius: '50%', fontSize: 11, fontWeight: 700, color: '#fff',
  background: 'linear-gradient(150deg, #FA7A05, #E86A00)',
}
const selfPill: React.CSSProperties = {
  fontSize: 10.5, fontWeight: 700, color: '#FA7A05',
  border: '1px solid rgba(250,122,5,0.4)', borderRadius: 999, padding: '1px 7px',
}
const disabledPill: React.CSSProperties = {
  fontSize: 10.5, fontWeight: 700, color: '#dc2626',
  border: '1px solid rgba(220,38,38,0.4)', borderRadius: 999, padding: '1px 7px',
}
