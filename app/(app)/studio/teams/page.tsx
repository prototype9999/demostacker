'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { useTranslation } from 'react-i18next'
import { supabase } from '@/lib/supabase'
import { useStudioAuth } from '@/components/studio/StudioAuthGate'
import { useOrg } from '@/lib/org-context'
import { errorMessage } from '@/lib/studio/demo-service'
import { filterMembers } from '@/lib/member-search'
import {
  type OrgMemberFull,
  type Team,
  addTeamMember,
  createTeam,
  deleteTeam,
  getTeam,
  listOrgMembers,
  listTeams,
  removeTeamMember,
  renameTeam,
} from '@/lib/studio/team-service'

function initialsFrom(value: string): string {
  const parts = value.trim().split(/[\s@.]+/).filter(Boolean)
  return ((parts[0]?.[0] ?? '') + (parts[1]?.[0] ?? '')).toUpperCase() || 'U'
}

// Org-shared Teams manager. Every org member can see all teams; the creator and
// org admins can rename a team and edit its membership (RLS enforces this — the
// read-only UI just reflects it). Members can remove themselves (leave).
export default function TeamsPage() {
  const { t } = useTranslation()
  const router = useRouter()
  const { user, online } = useStudioAuth()
  const { organization, role, isSuperadmin, canManageOrg, canCreate, loading: orgLoading } = useOrg()

  // Teams is a creator/admin surface (creators see it read-only; admins manage).
  // Viewers don't have this tab — redirect them to their Content Stacks home.
  useEffect(() => {
    if (!orgLoading && !canCreate) router.replace('/studio/content')
  }, [orgLoading, canCreate, router])

  const [teams, setTeams] = useState<Team[]>([])
  const [roster, setRoster] = useState<OrgMemberFull[]>([])
  const [memberIds, setMemberIds] = useState<string[]>([])
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [creating, setCreating] = useState(false)
  const [newName, setNewName] = useState('')
  const [nameDraft, setNameDraft] = useState('')
  const [query, setQuery] = useState('')
  const [toast, setToast] = useState('')
  const flash = useCallback((m: string) => { setToast(m); setTimeout(() => setToast(''), 2400) }, [])

  const selected = teams.find((t) => t.id === selectedId) ?? null
  const canEdit = !!selected && (selected.created_by === user?.id || role === 'admin' || isSuperadmin)

  const memberById = useMemo(() => {
    const m = new Map<string, OrgMemberFull>()
    for (const r of roster) m.set(r.id, r)
    return m
  }, [roster])

  // Load teams + org roster once.
  useEffect(() => {
    if (!supabase || !user) { setLoading(false); return }
    Promise.all([listTeams(supabase), listOrgMembers(supabase)])
      .then(([ts, rs]) => {
        setTeams(ts)
        setRoster(rs)
        setSelectedId((cur) => cur ?? ts[0]?.id ?? null)
      })
      .finally(() => setLoading(false))
  }, [user])

  // Load the selected team's members + sync the name draft.
  useEffect(() => {
    if (!supabase || !selectedId) { setMemberIds([]); return }
    setNameDraft(selected?.name ?? '')
    getTeam(supabase, selectedId).then((tm) => setMemberIds(tm?.memberIds ?? []))
  }, [selectedId, selected?.name])

  const create = async () => {
    if (!supabase || !user || !organization) return
    const name = newName.trim() || t('teams.untitled')
    try {
      const team = await createTeam(supabase, user, organization.id, name)
      setTeams((prev) => [...prev, team])
      setSelectedId(team.id)
      setNewName('')
      setCreating(false)
    } catch (e) {
      flash(errorMessage(e))
    }
  }

  const saveName = async () => {
    if (!supabase || !selected || !canEdit) return
    const name = nameDraft.trim()
    if (!name || name === selected.name) return
    try {
      await renameTeam(supabase, selected.id, name)
      setTeams((prev) => prev.map((x) => (x.id === selected.id ? { ...x, name } : x)))
      flash(t('teams.saved'))
    } catch (e) {
      flash(errorMessage(e))
    }
  }

  const remove = async () => {
    if (!supabase || !selected || !canEdit) return
    if (!confirm(t('teams.confirmDelete'))) return
    try {
      await deleteTeam(supabase, selected.id)
      setTeams((prev) => {
        const next = prev.filter((x) => x.id !== selected.id)
        setSelectedId(next[0]?.id ?? null)
        return next
      })
    } catch (e) {
      flash(errorMessage(e))
    }
  }

  const add = async (userId: string) => {
    if (!supabase || !selected) return
    try {
      await addTeamMember(supabase, selected.id, userId)
      setMemberIds((prev) => (prev.includes(userId) ? prev : [...prev, userId]))
      setQuery('')
    } catch (e) {
      flash(errorMessage(e))
    }
  }

  const drop = async (userId: string) => {
    if (!supabase || !selected) return
    try {
      await removeTeamMember(supabase, selected.id, userId)
      setMemberIds((prev) => prev.filter((id) => id !== userId))
    } catch (e) {
      flash(errorMessage(e))
    }
  }

  // Self-leave is allowed for any member even when they can't edit.
  const canLeave = !!selected && !canEdit && !!user && memberIds.includes(user.id)

  const addCandidates = useMemo(
    () => filterMembers(roster.filter((r) => !memberIds.includes(r.id)), query, 8),
    [roster, memberIds, query],
  )

  const members = memberIds.map((id) => memberById.get(id)).filter((m): m is OrgMemberFull => !!m)

  return (
    <div className="cs-app" style={{ minHeight: '100%', background: 'var(--bg)' }}>
      <div className="page rise" style={{ maxWidth: 960 }}>
        <div className="page-head" style={{ marginBottom: 20 }}>
          <div>
            <h1>{t('teams.title')}</h1>
            <p>{t('teams.subtitle')}</p>
          </div>
        </div>

        {!online ? (
          <Notice>{t('studio.offlineNotice')}</Notice>
        ) : !organization ? (
          <Notice>{t('teams.noOrg')}</Notice>
        ) : loading ? (
          <p style={{ color: 'var(--text-muted)' }}>{t('common.loading')}</p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-[260px_1fr] gap-6">
            {/* Team list */}
            <div className="flex flex-col gap-2">
              {teams.map((team) => {
                const active = team.id === selectedId
                return (
                  <button
                    key={team.id}
                    onClick={() => setSelectedId(team.id)}
                    className="text-left px-3 py-2.5 rounded-lg text-sm font-medium truncate"
                    style={{
                      background: active ? 'var(--primary-soft)' : 'var(--panel)',
                      border: `1px solid ${active ? 'var(--primary-border)' : 'var(--border)'}`,
                      color: active ? 'var(--primary-ink)' : 'var(--text)',
                    }}
                  >
                    <span className="block truncate">{team.name}</span>
                  </button>
                )
              })}

              {creating ? (
                <div className="flex flex-col gap-2 p-2 rounded-lg" style={{ border: '1px solid var(--primary-border)' }}>
                  <input
                    autoFocus
                    className="input"
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    onKeyDown={(e) => { if (e.key === 'Enter') create(); if (e.key === 'Escape') setCreating(false) }}
                    placeholder={t('teams.teamNamePlaceholder')}
                  />
                  <div className="flex gap-2">
                    <button className="btn btn-primary btn-sm" onClick={create}>{t('teams.createTeam')}</button>
                    <button className="btn btn-ghost btn-sm" onClick={() => { setCreating(false); setNewName('') }}>{t('teams.cancel')}</button>
                  </div>
                </div>
              ) : canManageOrg ? (
                <button
                  onClick={() => setCreating(true)}
                  className="px-3 py-2.5 rounded-lg text-sm font-medium flex items-center gap-2"
                  style={{ border: '1px dashed var(--border)', color: 'var(--text-muted)' }}
                >
                  <span style={{ fontSize: 16, lineHeight: 1 }}>+</span> {t('teams.newTeam')}
                </button>
              ) : null}

              {teams.length === 0 && !creating && (
                <p className="text-xs mt-1" style={{ color: 'var(--text-dim)' }}>{t('teams.empty')}</p>
              )}
            </div>

            {/* Team detail */}
            {selected ? (
              <div className="rounded-xl p-5" style={{ background: 'var(--panel)', border: '1px solid var(--border)', boxShadow: 'var(--sh-sm)' }}>
                <div className="flex items-center gap-3">
                  <input
                    className="input"
                    style={{ flex: 1, fontWeight: 700, fontSize: 16 }}
                    value={nameDraft}
                    disabled={!canEdit}
                    onChange={(e) => setNameDraft(e.target.value)}
                    onBlur={saveName}
                    onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur() }}
                  />
                  {canEdit && (
                    <button onClick={remove} className="px-3 py-2 rounded-md text-sm" style={{ color: '#dc2626' }}>
                      {t('teams.delete')}
                    </button>
                  )}
                </div>

                {!canEdit && (
                  <p className="text-xs mt-2" style={{ color: 'var(--text-muted)' }}>{t('teams.readOnlyNote')}</p>
                )}

                <div className="mt-4 pt-4" style={{ borderTop: '1px solid var(--border)' }}>
                  <div className="text-xs font-bold uppercase mb-3" style={{ color: 'var(--text-muted)', letterSpacing: '0.04em' }}>
                    {t('teams.memberCount', { count: members.length })}
                  </div>

                  {/* Add member (editors only) */}
                  {canEdit && (
                    <div className="mb-3">
                      <input
                        className="input"
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                        placeholder={t('teams.searchMembers')}
                      />
                      {addCandidates.length > 0 && (
                        <div className="mt-1 rounded-md overflow-hidden" style={{ border: '1px solid var(--border)' }}>
                          {addCandidates.map((m) => (
                            <button
                              key={m.id}
                              onClick={() => add(m.id)}
                              className="flex items-center gap-2.5 w-full text-left px-3 py-2"
                              style={{ color: 'var(--text)' }}
                              onMouseEnter={(e) => { e.currentTarget.style.background = 'var(--surface-hover)' }}
                              onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent' }}
                            >
                              <Avatar label={m.full_name || m.email} />
                              <span className="min-w-0">
                                <span className="block text-sm font-semibold truncate">{m.full_name || m.email}</span>
                                {m.full_name && <span className="block text-xs truncate" style={{ color: 'var(--text-muted)' }}>{m.email}</span>}
                              </span>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Member list */}
                  {members.length === 0 ? (
                    <p className="text-sm" style={{ color: 'var(--text-dim)' }}>{t('teams.noMembers')}</p>
                  ) : (
                    <div className="flex flex-col gap-1">
                      {members.map((m) => {
                        const isCreator = m.id === selected.created_by
                        const isSelf = m.id === user?.id
                        return (
                          <div key={m.id} className="flex items-center gap-2.5 px-2 py-1.5 rounded-md" style={{ background: 'var(--surface)' }}>
                            <Avatar label={m.full_name || m.email} />
                            <span className="min-w-0 flex-1">
                              <span className="block text-sm font-semibold truncate">{m.full_name || m.email}</span>
                              {m.full_name && <span className="block text-xs truncate" style={{ color: 'var(--text-muted)' }}>{m.email}</span>}
                            </span>
                            {isCreator && <Badge tone="primary">{t('teams.creatorBadge')}</Badge>}
                            {!isCreator && m.role === 'admin' && <Badge tone="teal">{t('teams.adminBadge')}</Badge>}
                            {canEdit && (
                              <button onClick={() => drop(m.id)} aria-label={t('teams.removeMember')} className="p-1" style={{ color: 'var(--text-muted)' }}>✕</button>
                            )}
                            {!canEdit && isSelf && canLeave && (
                              <button onClick={() => drop(m.id)} className="btn btn-ghost btn-sm">{t('teams.leave')}</button>
                            )}
                          </div>
                        )
                      })}
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <Notice>{t('teams.selectOrCreate')}</Notice>
            )}
          </div>
        )}
      </div>

      <div className={`toast ${toast ? 'show' : ''}`}>{toast}</div>
    </div>
  )
}

function Avatar({ label }: { label: string }) {
  return (
    <span
      className="flex items-center justify-center rounded-full text-white font-bold shrink-0"
      style={{ width: 28, height: 28, fontSize: 11, background: 'linear-gradient(150deg, #FA7A05, #E86A00)' }}
    >
      {initialsFrom(label)}
    </span>
  )
}

function Badge({ children, tone }: { children: React.ReactNode; tone: 'primary' | 'teal' }) {
  return (
    <span
      className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded"
      style={{
        color: tone === 'primary' ? 'var(--primary-ink)' : 'var(--teal)',
        background: tone === 'primary' ? 'var(--primary-soft)' : 'rgba(45,212,191,0.12)',
      }}
    >
      {children}
    </span>
  )
}

function Notice({ children }: { children: React.ReactNode }) {
  return <div className="rounded-xl p-10 text-center text-sm" style={{ border: '1px dashed var(--border)', color: 'var(--text-muted)' }}>{children}</div>
}
