'use client'

import { useEffect, useMemo, useState } from 'react'
import type { User } from '@supabase/supabase-js'
import { useTranslation } from 'react-i18next'
import { supabase } from '@/lib/supabase'
import { useOrg } from '@/lib/org-context'
import type { DemoEvent } from '@/lib/types'
import { errorMessage } from '@/lib/studio/demo-service'
import { filterMembers } from '@/lib/member-search'
import {
  type OrgMember,
  createCollabShare,
} from '@/lib/studio/collab-service'
import {
  type OrgMemberFull,
  type Team,
  getTeam,
  listOrgMembers,
  listTeams,
} from '@/lib/studio/team-service'
import Modal from '@/components/ui/Modal'

export type CollabTarget =
  | { kind: 'demo'; demoId: string; title: string }
  | { kind: 'stack'; stack: DemoEvent; title: string }
  | { kind: 'brand'; brandProfileId: string; title: string }

function initialsFrom(value: string): string {
  const parts = value.trim().split(/[\s@.]+/).filter(Boolean)
  return ((parts[0]?.[0] ?? '') + (parts[1]?.[0] ?? '')).toUpperCase() || 'U'
}

function memberLabel(m: OrgMember): string {
  return m.full_name?.trim() || m.email
}

/**
 * "Share with team" modal — tag colleagues in the same organization by searching
 * their name or email, optionally add a note, and send. Recipients receive an
 * in-app notification (and an email unless they opted out). Self-contained inline
 * styling so it works in both the `.cs-app` content page and the Tailwind demos page.
 */
export default function CollabShareModal({
  target,
  user,
  onClose,
  onSent,
}: {
  target: CollabTarget
  user: User
  onClose: () => void
  onSent?: (count: number) => void
}) {
  const { t } = useTranslation()
  const { organization } = useOrg()

  const [query, setQuery] = useState('')
  const [selected, setSelected] = useState<OrgMember[]>([])
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [warn, setWarn] = useState<string | null>(null)
  const [teams, setTeams] = useState<Team[]>([])
  const [roster, setRoster] = useState<OrgMemberFull[]>([])
  const [note, setNote] = useState<string | null>(null)

  // Load teams + the org roster so a whole team can be added as recipients at once.
  useEffect(() => {
    if (!supabase) return
    listTeams(supabase).then(setTeams)
    listOrgMembers(supabase).then(setRoster)
  }, [])

  const addTeam = async (team: Team) => {
    if (!supabase) return
    setNote(null)
    setError(null)
    const tm = await getTeam(supabase, team.id)
    const ids = (tm?.memberIds ?? []).filter((id) => id !== user.id)
    const members: OrgMember[] = ids
      .map((id) => roster.find((r) => r.id === id))
      .filter((r): r is OrgMemberFull => !!r)
      .map((r) => ({ id: r.id, full_name: r.full_name, email: r.email }))
    if (members.length === 0) {
      setNote(t('teams.teamHasNoMembers'))
      return
    }
    setSelected((prev) => {
      const next = [...prev]
      for (const m of members) if (!next.some((p) => p.id === m.id)) next.push(m)
      return next
    })
    setNote(t('teams.expandedNote', { team: team.name, count: members.length }))
  }

  const addRecipient = (m: OrgMember) => {
    setSelected((prev) => (prev.some((p) => p.id === m.id) ? prev : [...prev, m]))
    setQuery('')
  }
  const removeRecipient = (id: string) => setSelected((prev) => prev.filter((p) => p.id !== id))

  const send = async () => {
    if (!supabase || !organization) return
    if (selected.length === 0) {
      setError(t('collab.selectColleague'))
      return
    }
    setBusy(true)
    setError(null)
    setWarn(null)
    try {
      const { shareIds, notified } = await createCollabShare(supabase, user, {
        organizationId: organization.id,
        recipientIds: selected.map((m) => m.id),
        targetKind: target.kind,
        title: target.title,
        message: message.trim() || undefined,
        demoId: target.kind === 'demo' ? target.demoId : undefined,
        stack: target.kind === 'stack' ? target.stack : undefined,
        brandProfileId: target.kind === 'brand' ? target.brandProfileId : undefined,
      })
      // The share rows are saved, but the notify-colleague invoke failed — keep the
      // modal open with a warning rather than silently reporting success.
      if (!notified) {
        setWarn(t('collab.notifyWarning'))
        return
      }
      onSent?.(shareIds.length)
      onClose()
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  // Colleague suggestions: client-side tokenized/accent-insensitive filter over the
  // already-loaded org roster (supports first/last name in any order and "@" tags).
  // Excludes self and the already-selected; an empty query shows the first few.
  const visibleResults = useMemo<OrgMember[]>(() => {
    const candidates = roster
      .filter((r) => r.id !== user.id && !selected.some((s) => s.id === r.id))
      .map((r) => ({ id: r.id, full_name: r.full_name, email: r.email }))
    return filterMembers(candidates, query, 8)
  }, [roster, selected, query, user.id])

  return (
    <Modal open onClose={onClose} title={t('collab.modalTitle')} subtitle={target.title}>
      <div>
        {teams.length > 0 && (
          <div style={{ marginBottom: 14 }}>
            <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: 'var(--text-muted)', marginBottom: 6 }}>
              {t('teams.addTeam')}
            </label>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {teams.map((team) => (
                <button
                  key={team.id}
                  onClick={() => addTeam(team)}
                  style={{
                    display: 'inline-flex', alignItems: 'center', gap: 6, padding: '5px 11px',
                    borderRadius: 'var(--r-pill)', border: '1px solid var(--border)', background: 'var(--surface)',
                    color: 'var(--text)', fontSize: 12.5, fontWeight: 600, cursor: 'pointer',
                  }}
                >
                  <span style={{ color: 'var(--primary)' }}>+</span> {team.name}
                </button>
              ))}
            </div>
            {note && <p style={{ fontSize: 12, marginTop: 8, color: 'var(--text-muted)' }}>{note}</p>}
          </div>
        )}

        <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: 'var(--text-muted)', marginBottom: 6 }}>
          {t('collab.recipients')}
        </label>

        {/* Selected recipient chips */}
        {selected.length > 0 && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 8 }}>
            {selected.map((m) => (
              <span
                key={m.id}
                style={{
                  display: 'inline-flex', alignItems: 'center', gap: 6, padding: '4px 6px 4px 8px',
                  borderRadius: 'var(--r-pill)', background: 'var(--primary-soft)', color: 'var(--primary-ink)',
                  fontSize: 12.5, fontWeight: 600,
                }}
              >
                {memberLabel(m)}
                <button
                  onClick={() => removeRecipient(m.id)}
                  aria-label={t('collab.remove')}
                  style={{ border: 'none', background: 'none', color: 'inherit', cursor: 'pointer', lineHeight: 1, fontSize: 13, padding: 0 }}
                >✕</button>
              </span>
            ))}
          </div>
        )}

        <input
          autoFocus
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t('collab.searchPlaceholder')}
          className="input"
          style={{ width: '100%' }}
        />

        {/* Result list */}
        <div style={{ marginTop: 8, maxHeight: 220, overflowY: 'auto', border: visibleResults.length ? '1px solid var(--border)' : 'none', borderRadius: 'var(--r-md)' }}>
          {visibleResults.map((m) => (
            <button
              key={m.id}
              onClick={() => addRecipient(m)}
              style={{
                display: 'flex', alignItems: 'center', gap: 10, width: '100%', textAlign: 'left',
                padding: '8px 10px', border: 'none', background: 'none', cursor: 'pointer', color: 'var(--text)',
              }}
              onMouseEnter={(e) => { e.currentTarget.style.background = 'var(--surface-hover)' }}
              onMouseLeave={(e) => { e.currentTarget.style.background = 'none' }}
            >
              <span
                style={{
                  flexShrink: 0, width: 28, height: 28, borderRadius: '50%', fontSize: 11, fontWeight: 700,
                  color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center',
                  background: 'linear-gradient(150deg, #FA7A05, #E86A00)',
                }}
              >{initialsFrom(memberLabel(m))}</span>
              <span style={{ minWidth: 0 }}>
                <span style={{ display: 'block', fontSize: 13.5, fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{memberLabel(m)}</span>
                {m.full_name && <span style={{ display: 'block', fontSize: 12, color: 'var(--text-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{m.email}</span>}
              </span>
            </button>
          ))}
          {query.trim() && visibleResults.length === 0 && (
            <p style={{ fontSize: 12.5, color: 'var(--text-dim)', padding: '10px 4px', margin: 0 }}>{t('collab.noResults')}</p>
          )}
        </div>

        {/* Optional message */}
        <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: 'var(--text-muted)', margin: '16px 0 6px' }}>
          {t('collab.messageLabel')}
        </label>
        <textarea
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          placeholder={t('collab.messagePlaceholder')}
          rows={2}
          className="input"
          style={{ resize: 'none', width: '100%' }}
        />

        {error && <p style={{ fontSize: 12, marginTop: 12, color: 'var(--rose)' }}>{error}</p>}
        {warn && <p style={{ fontSize: 12, marginTop: 12, color: 'var(--primary)' }}>{warn}</p>}

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 18 }}>
          <button onClick={onClose} className="btn btn-ghost">{t('collab.cancel')}</button>
          <button onClick={send} disabled={busy || selected.length === 0} className="btn btn-primary">
            {busy ? t('collab.sending') : t('collab.send')}
          </button>
        </div>
      </div>
    </Modal>
  )
}
