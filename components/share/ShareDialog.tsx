'use client'

import { useEffect, useMemo, useState } from 'react'
import type { User } from '@supabase/supabase-js'
import { useTranslation } from 'react-i18next'
import { supabase } from '@/lib/supabase'
import { useOrg } from '@/lib/org-context'
import type { DemoEvent } from '@/lib/types'
import type { LibraryAsset } from '@/lib/studio/types'
import { type Hub, type HubSnapshot, toHubSnapshot } from '@/lib/studio/hub-types'
import { getHub, listOwnHubs } from '@/lib/studio/hub-service'
import { errorMessage } from '@/lib/studio/demo-service'
import { filterMembers } from '@/lib/member-search'
import { type OrgMember, createCollabShare, getDemoOrgShare, shareDemoOrgWide, unshareDemoOrgWide } from '@/lib/studio/collab-service'
import {
  type OrgMemberFull,
  type Team,
  getTeam,
  listOrgMembers,
  listTeams,
} from '@/lib/studio/team-service'
import {
  createShare,
  revokeShare,
  shareLink,
  updateShareSettings,
  updateHubShareSnapshot,
  findPublicShare,
  emailDomain,
  normalizeEmailDomains,
  SlugTakenError,
} from '@/lib/studio/share-service'
import type { Share, ShareGateMode, SharePresentation, SharePresentButton } from '@/lib/studio/share-types'
import Modal from '@/components/ui/Modal'

export type ShareDialogTarget =
  | { kind: 'demo'; demoId: string; title: string }
  | { kind: 'stack'; stack: DemoEvent; title: string }
  | { kind: 'brand'; brandProfileId: string; title: string }
  | { kind: 'hub'; hub: Hub; title: string }
  | { kind: 'library_asset'; asset: LibraryAsset; title: string }

type TabKey = 'colleagues' | 'external'

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/** Presentation landing buttons: keep the CTA row and nav pills sane. */
const MAX_PRESENT_BUTTONS = 5
const MAX_PRESENT_LABEL = 40

function newButtonId(): string {
  return Math.random().toString(36).slice(2, 8)
}

function initialsFrom(value: string): string {
  const parts = value.trim().split(/[\s@.]+/).filter(Boolean)
  return ((parts[0]?.[0] ?? '') + (parts[1]?.[0] ?? '')).toUpperCase() || 'U'
}

function memberLabel(m: OrgMember): string {
  return m.full_name?.trim() || m.email
}

/** ISO timestamp → 'YYYY-MM-DD' for a native date input (local end-of-day stored). */
function isoToDateInput(iso: string | null | undefined): string {
  if (!iso) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  return d.toISOString().slice(0, 10)
}

/** 'YYYY-MM-DD' → end-of-day ISO string (null when cleared). */
function dateInputToIso(value: string): string | null {
  if (!value) return null
  const d = new Date(`${value}T23:59:59`)
  return Number.isNaN(d.getTime()) ? null : d.toISOString()
}

/**
 * Unified sharing dialog covering both audiences on one screen: a "Colleagues"
 * tab (internal — tag org-mates, optional note, in-app notification) and a
 * "Leads & customers" tab (external — a public link with a custom slug, an
 * expiry, and an email gate). Brand targets only support the colleagues tab.
 * Self-contained inline styling on theme tokens so it works in both the
 * `.cs-app` content page and the Tailwind demos page.
 */
export default function ShareDialog({
  target,
  user,
  onClose,
  onSent,
  initialTab = 'colleagues',
  allowExternal = true,
  meta,
  savedNote = false,
}: {
  target: ShareDialogTarget
  user: User
  onClose: () => void
  onSent?: (count: number) => void
  initialTab?: TabKey
  allowExternal?: boolean
  /** Small context line under the title, e.g. "8 topics · 17 items". */
  meta?: string
  /** Show the "All changes saved" banner (opened from the editor's Save & share). */
  savedNote?: boolean
}) {
  const { t } = useTranslation()
  // Brand and Library-asset targets are internal-only: no public link exists for
  // them (ExternalTab's share-key builder has no branch for these kinds).
  const externalAllowed = target.kind !== 'brand' && target.kind !== 'library_asset' && allowExternal
  const [tab, setTab] = useState<TabKey>(externalAllowed ? initialTab : 'colleagues')

  return (
    <Modal
      open
      onClose={onClose}
      maxWidth={580}
      title={
        <span style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <span style={{ width: 40, height: 40, borderRadius: 12, flexShrink: 0, display: 'grid', placeItems: 'center', background: 'var(--primary-soft)', color: 'var(--primary-ink)' }}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M12 3 3 8l9 5 9-5-9-5Z" /><path d="m3 13 9 5 9-5" /></svg>
          </span>
          <span style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}>
            <span style={{ fontSize: 18, fontWeight: 800, letterSpacing: '-0.02em' }}>{t('share.modalTitle')}</span>
            <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {target.title}
              {meta ? <span style={{ fontWeight: 500, color: 'var(--text-dim)' }}> · {meta}</span> : null}
            </span>
          </span>
        </span>
      }
    >
      {savedNote && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 9, marginBottom: 14, padding: '10px 13px', borderRadius: 'var(--r-md)', background: 'var(--teal-soft)', color: 'var(--teal)', fontSize: 13, fontWeight: 700 }}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="9" /><path d="m8.5 12.5 2.5 2.5 5-5" /></svg>
          {t('contentHub.share.savedBanner')}
        </div>
      )}
      {externalAllowed && (
        <div style={{ display: 'flex', gap: 4, padding: 4, borderRadius: 'var(--r-md)', background: 'var(--surface)', border: '1px solid var(--border)', marginBottom: 18 }}>
          <TabButton active={tab === 'colleagues'} onClick={() => setTab('colleagues')} label={t('share.tabColleagues')}
            icon={<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="3.2" /><path d="M22 21v-2a4 4 0 0 0-3-3.85" /><path d="M16 3.15A4 4 0 0 1 16 11" /></svg>} />
          <TabButton active={tab === 'external'} onClick={() => setTab('external')} label={t('share.tabExternal')}
            icon={<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18" /></svg>} />
        </div>
      )}

      {tab === 'colleagues' ? (
        <ColleaguesTab target={target} user={user} onClose={onClose} onSent={onSent} />
      ) : (
        <ExternalTab target={target} user={user} onClose={onClose} />
      )}
    </Modal>
  )
}

function TabButton({ active, onClick, label, icon }: { active: boolean; onClick: () => void; label: string; icon: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      style={{
        flex: 1, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 8,
        padding: '9px 12px', border: 'none', borderRadius: 'var(--r-sm)', fontWeight: 700, fontSize: 13.5,
        cursor: 'pointer', fontFamily: 'var(--font-sans)',
        background: active ? 'var(--panel)' : 'transparent',
        color: active ? 'var(--text)' : 'var(--text-muted)',
        boxShadow: active ? 'var(--sh-sm)' : 'none',
      }}
    >
      {icon}
      {label}
    </button>
  )
}

const EYEBROW: React.CSSProperties = {
  display: 'block', fontSize: 11, fontWeight: 800, letterSpacing: '0.08em',
  textTransform: 'uppercase', color: 'var(--text-dim)',
}

const FOOTER: React.CSSProperties = {
  display: 'flex', alignItems: 'center', gap: 12, padding: '16px 0 0', marginTop: 18,
  borderTop: '1px solid var(--border)',
}

const ORG_MENU_ITEM: React.CSSProperties = {
  display: 'block', width: '100%', textAlign: 'left', padding: '8px 12px',
  border: 'none', background: 'none', color: 'var(--text)', fontSize: 13, fontWeight: 600, cursor: 'pointer',
}

/** Small square icon buttons in the landing-buttons editor (move / remove). */
const PRESENT_ICON_BTN: React.CSSProperties = {
  width: 26, height: 26, flexShrink: 0, display: 'grid', placeItems: 'center',
  border: '1px solid var(--border)', background: 'var(--surface)', borderRadius: 'var(--r-sm)',
  color: 'var(--text-muted)', fontSize: 12, cursor: 'pointer',
}

const PRESENT_SELECT: React.CSSProperties = {
  fontSize: 12.5, fontWeight: 700, color: 'var(--text)', padding: '6px 8px',
  borderRadius: 'var(--r-sm)', background: 'var(--surface)', border: '1px solid var(--border)',
  cursor: 'pointer', fontFamily: 'inherit', maxWidth: 170, flexShrink: 0,
}

// ─── Colleagues (internal) ────────────────────────────────────────────────────

function ColleaguesTab({
  target,
  user,
  onClose,
  onSent,
}: {
  target: ShareDialogTarget
  user: User
  onClose: () => void
  onSent?: (count: number) => void
}) {
  const { t } = useTranslation()
  const { organization } = useOrg()

  const [query, setQuery] = useState('')
  const [selected, setSelected] = useState<OrgMember[]>([])
  // Per-recipient access level — stored on hub shares ('view' | 'edit').
  const [roles, setRoles] = useState<Record<string, 'view' | 'edit'>>({})
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [warn, setWarn] = useState<string | null>(null)
  const [teams, setTeams] = useState<Team[]>([])
  const [roster, setRoster] = useState<OrgMemberFull[]>([])
  const [note, setNote] = useState<string | null>(null)
  // Org-wide ("Everyone at <company>") visibility — demos only, silent (no notify).
  const [orgShareId, setOrgShareId] = useState<string | null>(null)
  const [orgBusy, setOrgBusy] = useState(false)
  const [orgMenuOpen, setOrgMenuOpen] = useState(false)

  useEffect(() => {
    if (!supabase) return
    listTeams(supabase).then(setTeams)
    listOrgMembers(supabase).then(setRoster)
  }, [])

  useEffect(() => {
    if (!supabase || target.kind !== 'demo') return
    getDemoOrgShare(supabase, target.demoId).then((row) => setOrgShareId(row?.id ?? null))
  }, [target])

  const setOrgWide = async (on: boolean) => {
    setOrgMenuOpen(false)
    if (!supabase || !organization || target.kind !== 'demo') return
    if (on === !!orgShareId) return // no change — avoid a duplicate insert / redundant delete
    setOrgBusy(true)
    setError(null)
    try {
      if (on) {
        const id = await shareDemoOrgWide(supabase, user, {
          organizationId: organization.id,
          demoId: target.demoId,
          title: target.title,
        })
        setOrgShareId(id)
      } else {
        await unshareDemoOrgWide(supabase, target.demoId)
        setOrgShareId(null)
      }
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setOrgBusy(false)
    }
  }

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
      const base = {
        organizationId: organization.id,
        targetKind: target.kind,
        title: target.title,
        message: message.trim() || undefined,
        demoId: target.kind === 'demo' ? target.demoId : undefined,
        stack: target.kind === 'stack' ? target.stack : undefined,
        brandProfileId: target.kind === 'brand' ? target.brandProfileId : undefined,
        hubId: target.kind === 'hub' ? target.hub.id : undefined,
        asset: target.kind === 'library_asset' ? target.asset : undefined,
      }
      // Hub shares carry a per-recipient role; group so each insert batch is uniform.
      const groups =
        target.kind === 'hub'
          ? (['view', 'edit'] as const)
              .map((role) => ({ role, ids: selected.filter((m) => (roles[m.id] ?? 'view') === role).map((m) => m.id) }))
              .filter((g) => g.ids.length > 0)
          : [{ role: undefined, ids: selected.map((m) => m.id) }]
      let sent = 0
      let notified = true
      for (const group of groups) {
        const result = await createCollabShare(supabase, user, { ...base, recipientIds: group.ids, role: group.role })
        sent += result.shareIds.length
        notified = notified && result.notified
      }
      if (!notified) {
        setWarn(t('collab.notifyWarning'))
        return
      }
      onSent?.(sent)
      onClose()
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  const visibleResults = useMemo<OrgMember[]>(() => {
    const candidates = roster
      .filter((r) => r.id !== user.id && !selected.some((s) => s.id === r.id))
      .map((r) => ({ id: r.id, full_name: r.full_name, email: r.email }))
    return filterMembers(candidates, query, 6)
  }, [roster, selected, query, user.id])

  return (
    <div>
      {teams.length > 0 && (
        <div style={{ marginBottom: 14 }}>
          <label style={{ ...EYEBROW, marginBottom: 8 }}>{t('teams.addTeam')}</label>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {teams.map((team) => (
              <button
                key={team.id}
                onClick={() => addTeam(team)}
                style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '5px 11px', borderRadius: 'var(--r-pill)', border: '1px solid var(--border)', background: 'var(--surface)', color: 'var(--text)', fontSize: 12.5, fontWeight: 600, cursor: 'pointer' }}
              >
                <span style={{ color: 'var(--primary)' }}>+</span> {team.name}
              </button>
            ))}
          </div>
          {note && <p style={{ fontSize: 12, marginTop: 8, color: 'var(--text-muted)' }}>{note}</p>}
        </div>
      )}

      {/* Invite field */}
      <input
        autoFocus
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder={t('collab.searchPlaceholder')}
        className="input"
        style={{ width: '100%' }}
      />

      {/* Result list */}
      <div style={{ marginTop: 8, maxHeight: 180, overflowY: 'auto', border: visibleResults.length ? '1px solid var(--border)' : 'none', borderRadius: 'var(--r-md)' }}>
        {visibleResults.map((m) => (
          <button
            key={m.id}
            onClick={() => addRecipient(m)}
            style={{ display: 'flex', alignItems: 'center', gap: 10, width: '100%', textAlign: 'left', padding: '8px 10px', border: 'none', background: 'none', cursor: 'pointer', color: 'var(--text)' }}
            onMouseEnter={(e) => { e.currentTarget.style.background = 'var(--surface-hover)' }}
            onMouseLeave={(e) => { e.currentTarget.style.background = 'none' }}
          >
            <Avatar label={memberLabel(m)} />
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

      {/* People with access */}
      {selected.length > 0 && (
        <div style={{ marginTop: 16 }}>
          <span style={{ ...EYEBROW, marginBottom: 8 }}>{t('share.peopleWithAccess')}</span>
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            {selected.map((m) => (
              <div key={m.id} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '8px 0' }}>
                <Avatar label={memberLabel(m)} size={34} />
                <div style={{ flex: 1, minWidth: 0, lineHeight: 1.3 }}>
                  <div style={{ fontSize: 13.5, fontWeight: 700, color: 'var(--text)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{memberLabel(m)}</div>
                  {m.full_name && <div style={{ fontSize: 12, color: 'var(--text-dim)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{m.email}</div>}
                </div>
                {target.kind === 'hub' ? (
                  <select
                    value={roles[m.id] ?? 'view'}
                    onChange={(e) => setRoles((prev) => ({ ...prev, [m.id]: e.target.value as 'view' | 'edit' }))}
                    aria-label={t('contentHub.share.roleLabel')}
                    style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--text-muted)', padding: '5px 8px', borderRadius: 'var(--r-sm)', background: 'var(--surface)', border: '1px solid var(--border)', cursor: 'pointer', fontFamily: 'inherit' }}
                  >
                    <option value="view">{t('share.canView')}</option>
                    <option value="edit">{t('contentHub.share.canEdit')}</option>
                  </select>
                ) : (
                  <span style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--text-muted)' }}>{t('share.canView')}</span>
                )}
                <button
                  onClick={() => removeRecipient(m.id)}
                  aria-label={t('collab.remove')}
                  style={{ border: 'none', background: 'none', color: 'var(--text-muted)', cursor: 'pointer', lineHeight: 1, fontSize: 14, padding: 4 }}
                >✕</button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Everyone at <company> — org-wide visibility, applied immediately & silently */}
      {target.kind === 'demo' && organization && (
        <div style={{ marginTop: 16, display: 'flex', alignItems: 'center', gap: 12, padding: 12, borderRadius: 'var(--r-md)', border: '1px solid var(--border)', background: 'var(--surface)' }}>
          <span style={{ width: 34, height: 34, borderRadius: 8, display: 'grid', placeItems: 'center', background: 'var(--primary-soft)', color: 'var(--primary)', flexShrink: 0 }}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 21h18M6 21V8l6-4 6 4v13M10 21v-5h4v5" /></svg>
          </span>
          <div style={{ flex: 1, minWidth: 0, lineHeight: 1.35 }}>
            <div style={{ fontSize: 13.5, fontWeight: 700, color: 'var(--text)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{t('share.everyoneAt', { org: organization.name })}</div>
            <div style={{ fontSize: 12, color: 'var(--text-dim)' }}>{t('share.everyoneAtSub')}</div>
          </div>
          <div style={{ position: 'relative', flexShrink: 0 }}>
            <button
              onClick={() => setOrgMenuOpen((o) => !o)}
              disabled={orgBusy}
              style={{ display: 'inline-flex', alignItems: 'center', gap: 4, padding: '5px 10px', borderRadius: 'var(--r-sm)', border: '1px solid var(--border)', background: 'var(--panel)', color: orgShareId ? 'var(--text)' : 'var(--text-muted)', fontSize: 12.5, fontWeight: 600, cursor: 'pointer' }}
            >
              {orgShareId ? t('share.canView') : t('share.noAccess')}
              <span style={{ fontSize: 9 }}>▾</span>
            </button>
            {orgMenuOpen && (
              <>
                <div style={{ position: 'fixed', inset: 0, zIndex: 10 }} onClick={() => setOrgMenuOpen(false)} />
                <div style={{ position: 'absolute', right: 0, marginTop: 4, zIndex: 20, minWidth: 150, background: 'var(--panel)', border: '1px solid var(--panel-border)', borderRadius: 'var(--r-md)', boxShadow: 'var(--sh-lg)', overflow: 'hidden' }}>
                  <button onClick={() => setOrgWide(true)} style={ORG_MENU_ITEM}>{orgShareId ? '✓ ' : ''}{t('share.canView')}</button>
                  <button onClick={() => setOrgWide(false)} style={{ ...ORG_MENU_ITEM, color: 'var(--rose)' }}>{t('share.removeAccess')}</button>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* Optional message */}
      <label style={{ ...EYEBROW, margin: '16px 0 6px' }}>{t('collab.messageLabel')}</label>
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

      <div style={FOOTER}>
        <FooterNote icon="shield" text={t('share.footerColleagues', { count: selected.length })} />
        <div style={{ flex: 1 }} />
        <button onClick={onClose} className="btn btn-ghost btn-sm">{t('share.done')}</button>
        <button onClick={send} disabled={busy || selected.length === 0} className="btn btn-primary btn-sm">
          {busy ? t('collab.sending') : t('share.sendInvites')}
        </button>
      </div>
    </div>
  )
}

// ─── External (leads & customers) ─────────────────────────────────────────────

function ExternalTab({
  target,
  user,
  onClose,
}: {
  target: ShareDialogTarget
  user: User
  onClose: () => void
}) {
  const { t } = useTranslation()
  const { hasFeature } = useOrg()
  const [share, setShare] = useState<Share | null>(null)
  const [slug, setSlug] = useState('')
  const [expiresAt, setExpiresAt] = useState<string | null>(null)
  const [gateMode, setGateMode] = useState<ShareGateMode>('none')
  const [presentation, setPresentation] = useState<SharePresentation | null>(null)
  const [domainsText, setDomainsText] = useState('')
  const [busy, setBusy] = useState(false)
  const [copied, setCopied] = useState(false)
  const [embedCopied, setEmbedCopied] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // Real link engagement for hub shares ("Link active · N views, M leads captured").
  const [linkStats, setLinkStats] = useState<{ views: number; leads: number } | null>(null)
  // Other stacks a presentation landing button can point at (own, active).
  const [stackOptions, setStackOptions] = useState<Hub[]>([])

  useEffect(() => {
    if (!supabase || target.kind !== 'hub' || target.hub.layout !== 'stack') return
    listOwnHubs(supabase, user)
      .then((hubs) =>
        setStackOptions(hubs.filter((h) => h.layout === 'stack' && !h.archived_at && h.id !== target.hub.id)),
      )
      .catch(() => {})
  }, [target, user])

  useEffect(() => {
    if (!supabase || target.kind !== 'hub' || !share) {
      setLinkStats(null)
      return
    }
    supabase
      .from('share_events')
      .select('session_id, email, event_type')
      .eq('share_id', share.id)
      .then(({ data }) => {
        const sessions = new Set<string>()
        const leads = new Set<string>()
        for (const e of (data ?? []) as { session_id: string; email: string | null; event_type: string }[]) {
          if (e.event_type === 'open' || e.event_type === 'return' || e.event_type === 'step_view') sessions.add(e.session_id)
          if (e.email && (e.event_type === 'lead_capture' || e.event_type === 'open')) leads.add(e.email.toLowerCase())
        }
        setLinkStats({ views: sessions.size, leads: leads.size })
      })
  }, [target, share])

  // Load an existing active public share for this target so the link/settings persist.
  useEffect(() => {
    if (!supabase || target.kind === 'brand' || target.kind === 'library_asset') return
    const key =
      target.kind === 'demo'
        ? { kind: 'demo' as const, demoId: target.demoId }
        : target.kind === 'hub'
          ? { kind: 'hub' as const, hubId: target.hub.id }
          : { kind: 'stack' as const, stackId: target.stack.id }
    findPublicShare(supabase, user, key)
      .then((s) => {
        if (!s) return
        setShare(s)
        setSlug(s.slug ?? '')
        setExpiresAt(s.expires_at ?? null)
        setGateMode(s.gate_mode ?? (s.require_email ? 'email' : 'none'))
        // Pre-button presentation shares get their implied pair materialized
        // for the editor (persisted only if the owner actually edits).
        const p = s.presentation ?? null
        setPresentation(
          p && !p.buttons?.length ? { ...p, buttons: seedButtons(!!p.roi), hubs: p.hubs ?? {} } : p,
        )
        // Hub links stay live-ish: re-freeze the snapshot each time the owner
        // opens the dialog so the public page reflects the latest edits — the
        // other stacks referenced by presentation buttons included.
        if (target.kind === 'hub') {
          updateHubShareSnapshot(supabase!, s.id, toHubSnapshot(target.hub)).catch(() => {})
          const hubIds = (p?.buttons ?? [])
            .filter((b) => b.target === 'hub' && b.hub_id)
            .map((b) => b.hub_id!)
          if (hubIds.length > 0) {
            Promise.all(hubIds.map((id) => getHub(supabase!, user, id)))
              .then((rows) => {
                const hubs = { ...(p!.hubs ?? {}) }
                let changed = false
                for (const h of rows) {
                  if (h) {
                    hubs[h.id] = toHubSnapshot(h)
                    changed = true
                  }
                }
                if (!changed) return
                setPresentation((prev) => (prev ? { ...prev, hubs } : prev))
                updateShareSettings(supabase!, s.id, { presentation: { ...p!, hubs } }).catch(() => {})
              })
              .catch(() => {})
          }
        }
      })
      .catch(() => {})
  }, [user, target])

  const publicOn = !!share
  const ownerDomain = emailDomain(user.email)

  // Only the typed domains are stored in the visible allowlist; the owner's own
  // domain travels separately (owner_email_domain) so viewers never see it.
  const buildDomainList = () => normalizeEmailDomains(domainsText)

  const togglePublic = async () => {
    if (!supabase || target.kind === 'brand' || target.kind === 'library_asset') return
    setBusy(true)
    setError(null)
    try {
      if (share) {
        await revokeShare(supabase, share.id)
        setShare(null)
      } else {
        const created = await createShare(supabase, user, {
          targetKind: target.kind,
          audience: 'public',
          title: target.title,
          demoId: target.kind === 'demo' ? target.demoId : undefined,
          stack: target.kind === 'stack' ? target.stack : undefined,
          hubId: target.kind === 'hub' ? target.hub.id : undefined,
          hubSnapshot: target.kind === 'hub' ? toHubSnapshot(target.hub) : undefined,
          slug: slug || null,
          expiresAt,
          gateMode,
          allowedEmailDomains: buildDomainList(),
          ownerEmailDomain: ownerDomain,
        })
        setShare(created)
        setSlug(created.slug ?? '')
        setPresentation(created.presentation ?? null)
      }
    } catch (e) {
      setError(e instanceof SlugTakenError ? t('share.slugTaken') : errorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  const link = share ? shareLink(share.slug || share.share_token) : ''

  const copy = () => {
    if (!link) return
    navigator.clipboard.writeText(link)
    setCopied(true)
    setTimeout(() => setCopied(false), 1500)
  }

  const persist = async (patch: { slug?: string | null; expiresAt?: string | null; gateMode?: ShareGateMode; allowedEmailDomains?: string[] | null; ownerEmailDomain?: string | null; presentation?: SharePresentation | null }) => {
    if (!supabase || !share) return
    setError(null)
    try {
      await updateShareSettings(supabase, share.id, patch)
      setShare((prev) =>
        prev
          ? {
              ...prev,
              slug: patch.slug !== undefined ? patch.slug : prev.slug,
              expires_at: patch.expiresAt !== undefined ? patch.expiresAt : prev.expires_at,
              gate_mode: patch.gateMode !== undefined ? patch.gateMode : prev.gate_mode,
              require_email: patch.gateMode !== undefined ? patch.gateMode !== 'none' : prev.require_email,
              allowed_email_domains:
                patch.allowedEmailDomains !== undefined ? patch.allowedEmailDomains : prev.allowed_email_domains,
              owner_email_domain:
                patch.ownerEmailDomain !== undefined ? patch.ownerEmailDomain : prev.owner_email_domain,
              presentation: patch.presentation !== undefined ? patch.presentation : prev.presentation,
            }
          : prev,
      )
    } catch (e) {
      setError(e instanceof SlugTakenError ? t('share.slugTaken') : errorMessage(e))
    }
  }

  const commitSlug = () => {
    const next = slug.trim()
    if ((share?.slug ?? '') === next) return
    persist({ slug: next || null })
  }

  const setExpiry = (value: string) => {
    const iso = dateInputToIso(value)
    setExpiresAt(iso)
    persist({ expiresAt: iso })
  }

  const toggleExpiry = () => {
    if (expiresAt) {
      setExpiresAt(null)
      persist({ expiresAt: null })
    } else {
      // default to 30 days out
      const iso = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString()
      setExpiresAt(iso)
      persist({ expiresAt: iso })
    }
  }

  const setGate = (mode: ShareGateMode) => {
    setGateMode(mode)
    persist({ gateMode: mode })
  }

  const commitDomains = () => {
    const next = buildDomainList()
    setDomainsText(next.join(', '))
    const prev = share?.allowed_email_domains ?? []
    if (prev.join(',') === next.join(',')) return
    persist({ allowedEmailDomains: next.length ? next : null, ownerEmailDomain: ownerDomain })
  }

  // ── Event presentation mode — stack hubs only ──────────────────────────────
  // ROI availability is stamped at save time so the anon viewer page never has
  // to ask about the org's feature flags; the landing buttons (and the other
  // stacks they point at, frozen as snapshots) ride the same jsonb.
  const presentable = target.kind === 'hub' && target.hub.layout === 'stack'
  const canRoi = hasFeature('calculator')

  const seedButtons = (roi: boolean): SharePresentButton[] => [
    { id: newButtonId(), label: t('landing.exploreDemos'), target: 'demos' },
    ...(roi ? [{ id: newButtonId(), label: t('landing.calculateRoi'), target: 'roi' as const }] : []),
  ]

  /** Drop snapshots no button references any more; keep `roi` in sync. */
  const normalizePresentation = (p: SharePresentation): SharePresentation => {
    const buttons = p.buttons ?? []
    const hubs: Record<string, HubSnapshot> = {}
    for (const b of buttons) {
      if (b.target === 'hub' && b.hub_id && p.hubs?.[b.hub_id]) hubs[b.hub_id] = p.hubs[b.hub_id]
    }
    return { roi: buttons.some((b) => b.target === 'roi'), buttons, hubs }
  }

  const setPresentationMode = (next: SharePresentation | null) => {
    const normalized = next ? normalizePresentation(next) : null
    setPresentation(normalized)
    persist({ presentation: normalized })
  }

  /** Label typing stays local; the blur/select handlers persist. */
  const setLocalButtons = (buttons: SharePresentButton[]) =>
    setPresentation((prev) => (prev ? { ...prev, buttons } : prev))

  const commitButtons = (buttons: SharePresentButton[], hubs?: Record<string, HubSnapshot>) => {
    if (!presentation) return
    setPresentationMode({ ...presentation, buttons, hubs: hubs ?? presentation.hubs })
  }

  const changeButtonTarget = (idx: number, value: string) => {
    if (!presentation) return
    const buttons = [...(presentation.buttons ?? [])]
    const b = { ...buttons[idx] }
    if (value.startsWith('hub:')) {
      const hubId = value.slice(4)
      const hub = stackOptions.find((h) => h.id === hubId)
      b.target = 'hub'
      b.hub_id = hubId
      delete b.url
      if (!b.label.trim() && hub) b.label = hub.name.slice(0, MAX_PRESENT_LABEL)
      buttons[idx] = b
      const hubs = { ...(presentation.hubs ?? {}) }
      if (hub) hubs[hubId] = toHubSnapshot(hub)
      commitButtons(buttons, hubs)
      return
    }
    b.target = value as SharePresentButton['target']
    delete b.hub_id
    if (value !== 'url') delete b.url
    if (!b.label.trim()) {
      if (value === 'demos') b.label = t('landing.exploreDemos')
      else if (value === 'roi') b.label = t('landing.calculateRoi')
    }
    buttons[idx] = b
    commitButtons(buttons)
  }

  const addButton = () => {
    if (!presentation || (presentation.buttons ?? []).length >= MAX_PRESENT_BUTTONS) return
    commitButtons([...(presentation.buttons ?? []), { id: newButtonId(), label: '', target: 'demos' }])
  }

  const moveButton = (idx: number) => {
    if (!presentation || idx <= 0) return
    const buttons = [...(presentation.buttons ?? [])]
    ;[buttons[idx - 1], buttons[idx]] = [buttons[idx], buttons[idx - 1]]
    commitButtons(buttons)
  }

  const removeButton = (idx: number) => {
    if (!presentation) return
    commitButtons((presentation.buttons ?? []).filter((_, j) => j !== idx))
  }

  const embedSnippet = share
    ? `<iframe src="${link}&embed=1" width="100%" height="640" style="border:0;border-radius:12px" allow="fullscreen" loading="lazy"></iframe>`
    : ''

  const copyEmbed = () => {
    if (!embedSnippet) return
    navigator.clipboard.writeText(embedSnippet)
    setEmbedCopied(true)
    setTimeout(() => setEmbedCopied(false), 1500)
  }

  return (
    <div>
      {/* Public link toggle */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '13px 15px', borderRadius: 'var(--r-md)', border: `1px solid ${publicOn ? 'var(--primary-border)' : 'var(--border)'}`, background: publicOn ? 'var(--primary-softer)' : 'var(--surface)' }}>
        <span style={{ width: 36, height: 36, borderRadius: 999, flexShrink: 0, display: 'grid', placeItems: 'center', background: publicOn ? 'var(--primary)' : 'var(--surface)', color: publicOn ? '#fff' : 'var(--text-muted)', boxShadow: publicOn ? 'var(--sh-primary)' : 'none' }}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><path d="M10 13a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-1.5 1.5" /><path d="M14 11a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l1.5-1.5" /></svg>
        </span>
        <div style={{ flex: 1, minWidth: 0, lineHeight: 1.35 }}>
          <div style={{ fontSize: 13.5, fontWeight: 700, color: 'var(--text)' }}>{t('share.publicLinkTitle')}</div>
          <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{t('share.publicLinkDesc')}</div>
        </div>
        <Switch on={publicOn} disabled={busy} onClick={togglePublic} />
      </div>

      {publicOn && (
        <>
          {/* Link field */}
          <div style={{ display: 'flex', gap: 9, marginTop: 12 }}>
            <div style={{ flex: 1, display: 'flex', alignItems: 'center', gap: 10, minWidth: 0, padding: '11px 14px', border: '1.5px solid var(--border)', background: 'var(--input-bg)', borderRadius: 'var(--r-md)' }}>
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="var(--text-dim)" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}><path d="M10 13a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-1.5 1.5" /><path d="M14 11a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l1.5-1.5" /></svg>
              <span style={{ flex: 1, minWidth: 0, fontSize: 13, color: 'var(--text)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', fontFamily: 'var(--font-mono)' }}>{link}</span>
            </div>
            <button onClick={copy} className="btn btn-primary" style={{ flexShrink: 0 }}>
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><rect x="9" y="9" width="11" height="11" rx="2" /><path d="M5 15V5a2 2 0 0 1 2-2h10" /></svg>
              {copied ? t('share.copied') : t('share.copy')}
            </button>
          </div>

          {/* Custom slug */}
          <div style={{ marginTop: 10 }}>
            <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: 'var(--text-muted)', marginBottom: 6 }}>{t('share.customLinkLabel')}</label>
            <input
              value={slug}
              onChange={(e) => setSlug(e.target.value)}
              onBlur={commitSlug}
              onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur() }}
              placeholder={t('share.slugPlaceholder')}
              className="input"
              style={{ width: '100%', fontFamily: 'var(--font-mono)', fontSize: 13 }}
            />
          </div>

          {/* Event presentation mode (stack hubs) */}
          {presentable && (
            <>
              <span style={{ ...EYEBROW, margin: '18px 0 6px' }}>{t('share.presentSection')}</span>
              <div style={{ display: 'flex', flexDirection: 'column' }}>
                <ControlRow
                  on={!!presentation}
                  icon={<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><rect x="2" y="4" width="20" height="13" rx="2" /><path d="M12 17v4M8 21h8" /></svg>}
                  title={t('share.presentTitle')}
                  desc={t('share.presentDesc')}
                  control={
                    <Switch
                      on={!!presentation}
                      onClick={() =>
                        setPresentationMode(presentation ? null : { buttons: seedButtons(canRoi), hubs: {} })
                      }
                    />
                  }
                />
                {presentation && (
                  <div style={{ padding: '0 4px 11px 46px' }}>
                    <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: 'var(--text-muted)', marginBottom: 2 }}>
                      {t('share.presentButtonsLabel')}
                    </label>
                    <p style={{ margin: '0 0 8px', fontSize: 11.5, color: 'var(--text-dim)' }}>{t('share.presentButtonsHint')}</p>
                    {(presentation.buttons ?? []).map((b, i) => (
                      <div key={b.id} style={{ marginBottom: 6 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          <button
                            onClick={() => moveButton(i)}
                            disabled={i === 0}
                            aria-label={t('share.presentMoveUp')}
                            style={{ ...PRESENT_ICON_BTN, opacity: i === 0 ? 0.4 : 1, cursor: i === 0 ? 'default' : 'pointer' }}
                          >↑</button>
                          <input
                            value={b.label}
                            maxLength={MAX_PRESENT_LABEL}
                            placeholder={t('share.presentButtonPlaceholder')}
                            aria-label={t('share.presentButtonPlaceholder')}
                            className="input"
                            style={{ flex: 1, minWidth: 0, fontSize: 12.5, padding: '6px 9px' }}
                            onChange={(e) =>
                              setLocalButtons(
                                (presentation.buttons ?? []).map((x, j) => (j === i ? { ...x, label: e.target.value } : x)),
                              )
                            }
                            onBlur={() => commitButtons(presentation.buttons ?? [])}
                          />
                          <select
                            value={b.target === 'hub' ? `hub:${b.hub_id}` : b.target}
                            onChange={(e) => changeButtonTarget(i, e.target.value)}
                            aria-label={t('share.presentTargetLabel')}
                            style={PRESENT_SELECT}
                          >
                            <option value="demos">{t('share.presentTargetThisStack')}</option>
                            {(canRoi || b.target === 'roi') && <option value="roi">{t('share.presentTargetRoi')}</option>}
                            {stackOptions.length > 0 && (
                              <optgroup label={t('share.presentOtherStacks')}>
                                {stackOptions.map((h) => (
                                  <option key={h.id} value={`hub:${h.id}`}>{h.name}</option>
                                ))}
                              </optgroup>
                            )}
                            {b.target === 'hub' && b.hub_id && !stackOptions.some((h) => h.id === b.hub_id) && (
                              <option value={`hub:${b.hub_id}`}>
                                {presentation.hubs?.[b.hub_id]?.name ?? t('share.presentMissingStack')}
                              </option>
                            )}
                            <option value="url">{t('share.presentTargetUrl')}</option>
                          </select>
                          <button
                            onClick={() => removeButton(i)}
                            aria-label={t('collab.remove')}
                            style={PRESENT_ICON_BTN}
                          >✕</button>
                        </div>
                        {b.target === 'url' && (
                          <input
                            value={b.url ?? ''}
                            placeholder={t('share.presentUrlPlaceholder')}
                            aria-label={t('share.presentTargetUrl')}
                            className="input"
                            style={{ width: '100%', marginTop: 4, fontSize: 12, fontFamily: 'var(--font-mono)', padding: '6px 9px' }}
                            onChange={(e) =>
                              setLocalButtons(
                                (presentation.buttons ?? []).map((x, j) => (j === i ? { ...x, url: e.target.value } : x)),
                              )
                            }
                            onBlur={() => commitButtons(presentation.buttons ?? [])}
                          />
                        )}
                      </div>
                    ))}
                    {(presentation.buttons ?? []).length < MAX_PRESENT_BUTTONS && (
                      <button onClick={addButton} className="btn btn-ghost btn-sm" style={{ marginTop: 2 }}>
                        + {t('share.presentAddButton')}
                      </button>
                    )}
                  </div>
                )}
              </div>
            </>
          )}

          {/* Embed on a website */}
          <span style={{ ...EYEBROW, margin: '18px 0 6px' }}>{t('share.embedTitle')}</span>
          <p style={{ margin: '0 0 8px', fontSize: 12, color: 'var(--text-muted)' }}>{t('share.embedDesc')}</p>
          <div style={{ display: 'flex', gap: 9, alignItems: 'stretch' }}>
            <code
              style={{
                flex: 1, minWidth: 0, display: 'block', padding: '10px 12px', borderRadius: 'var(--r-md)',
                border: '1.5px solid var(--border)', background: 'var(--input-bg)', color: 'var(--text-muted)',
                fontFamily: 'var(--font-mono)', fontSize: 11.5, lineHeight: 1.5,
                whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
              }}
              title={embedSnippet}
            >
              {embedSnippet}
            </code>
            <button onClick={copyEmbed} className="btn btn-ghost" style={{ flexShrink: 0 }}>
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><rect x="9" y="9" width="11" height="11" rx="2" /><path d="M5 15V5a2 2 0 0 1 2-2h10" /></svg>
              {embedCopied ? t('share.copied') : t('share.embedCopy')}
            </button>
          </div>

          {/* Access & lead capture */}
          <span style={{ ...EYEBROW, margin: '18px 0 6px' }}>{t('share.accessSection')}</span>
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            <ControlRow
              on={gateMode !== 'none'}
              icon={<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="3.2" /><path d="M19 8v6M22 11h-6" /></svg>}
              title={t('share.gateTitle')}
              desc={t('share.gateDesc')}
              control={
                <select
                  value={gateMode}
                  onChange={(e) => setGate(e.target.value as ShareGateMode)}
                  aria-label={t('share.gateTitle')}
                  style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--text)', padding: '6px 8px', borderRadius: 'var(--r-sm)', background: 'var(--surface)', border: '1px solid var(--border)', cursor: 'pointer', fontFamily: 'inherit', maxWidth: 160 }}
                >
                  <option value="none">{t('share.gateNone')}</option>
                  <option value="email">{t('share.gateEmail')}</option>
                  <option value="name_email">{t('share.gateNameEmail')}</option>
                </select>
              }
            />
            {gateMode !== 'none' && (
              <div style={{ padding: '0 4px 11px 46px' }}>
                <input
                  value={domainsText}
                  onChange={(e) => setDomainsText(e.target.value)}
                  onBlur={commitDomains}
                  onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur() }}
                  placeholder={t('share.gateDomainsPlaceholder')}
                  aria-label={t('share.gateDomainsLabel')}
                  className="input"
                  style={{ width: '100%', fontSize: 12.5 }}
                />
                <p style={{ margin: '5px 1px 0', fontSize: 11.5, color: 'var(--text-dim)' }}>
                  {ownerDomain
                    ? t('share.gateDomainsHint', { domain: ownerDomain })
                    : t('share.gateDomainsHintNoDomain')}
                </p>
              </div>
            )}
            <ControlRow
              on={!!expiresAt}
              border
              icon={<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg>}
              title={t('share.expiresTitle')}
              desc={t('share.expiresDesc')}
              control={
                expiresAt ? (
                  <input
                    type="date"
                    value={isoToDateInput(expiresAt)}
                    onChange={(e) => setExpiry(e.target.value)}
                    className="input"
                    style={{ width: 'auto', padding: '6px 10px', fontSize: 12.5 }}
                  />
                ) : (
                  <Switch on={false} onClick={toggleExpiry} />
                )
              }
              onIconClick={expiresAt ? toggleExpiry : undefined}
            />
          </div>
        </>
      )}

      {error && <p style={{ fontSize: 12, marginTop: 12, color: 'var(--rose)' }}>{error}</p>}

      <div style={FOOTER}>
        <FooterNote
          icon="shield"
          text={
            publicOn
              ? target.kind === 'hub' && linkStats
                ? t('contentHub.share.footLinkStats', { views: linkStats.views, leads: linkStats.leads })
                : t('share.footerExternalOn')
              : t('share.footerExternalOff')
          }
        />
        <div style={{ flex: 1 }} />
        <button onClick={onClose} className="btn btn-ghost btn-sm">{t('share.done')}</button>
        <button onClick={publicOn ? copy : togglePublic} disabled={busy} className="btn btn-primary btn-sm">
          {publicOn ? (copied ? t('share.copied') : t('share.copyAndShare')) : busy ? t('share.creating') : t('share.createLink')}
        </button>
      </div>
    </div>
  )
}

// ─── Shared bits ──────────────────────────────────────────────────────────────

function Avatar({ label, size = 28 }: { label: string; size?: number }) {
  return (
    <span style={{ width: size, height: size, borderRadius: '50%', flexShrink: 0, display: 'grid', placeItems: 'center', color: '#fff', fontSize: size > 30 ? 12 : 11, fontWeight: 800, background: 'linear-gradient(150deg, #FA7A05, #E86A00)' }}>
      {initialsFrom(label)}
    </span>
  )
}

function Switch({ on, onClick, disabled }: { on: boolean; onClick: () => void; disabled?: boolean }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      onClick={onClick}
      disabled={disabled}
      style={{ width: 42, height: 24, borderRadius: 99, border: 'none', background: on ? 'var(--primary)' : 'var(--border)', position: 'relative', flexShrink: 0, cursor: disabled ? 'default' : 'pointer', opacity: disabled ? 0.6 : 1, transition: '0.18s var(--ease)' }}
    >
      <span style={{ position: 'absolute', top: 2, left: on ? 20 : 2, width: 20, height: 20, borderRadius: 99, background: '#fff', boxShadow: '0 1px 3px rgba(0,0,0,0.25)', transition: '0.18s var(--ease)' }} />
    </button>
  )
}

function ControlRow({
  on,
  icon,
  title,
  desc,
  control,
  border,
  onIconClick,
}: {
  on: boolean
  icon: React.ReactNode
  title: string
  desc: string
  control: React.ReactNode
  border?: boolean
  onIconClick?: () => void
}) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '11px 4px', borderTop: border ? '1px solid var(--border)' : 'none' }}>
      <span
        onClick={onIconClick}
        style={{ width: 30, height: 30, borderRadius: 8, flexShrink: 0, display: 'grid', placeItems: 'center', cursor: onIconClick ? 'pointer' : 'default', background: on ? 'var(--primary-soft)' : 'var(--surface)', color: on ? 'var(--primary-ink)' : 'var(--text-muted)' }}
      >{icon}</span>
      <div style={{ flex: 1, minWidth: 0, lineHeight: 1.3 }}>
        <div style={{ fontSize: 13.5, fontWeight: 700, color: 'var(--text)' }}>{title}</div>
        <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{desc}</div>
      </div>
      {control}
    </div>
  )
}

function FooterNote({ text }: { icon: 'shield'; text: string }) {
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7, fontSize: 12.5, color: 'var(--text-muted)', fontWeight: 600 }}>
      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z" /></svg>
      {text}
    </span>
  )
}
