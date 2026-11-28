'use client'

import { useCallback, useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { useTranslation } from 'react-i18next'
import { supabase } from '@/lib/supabase'
import { useOrg } from '@/lib/org-context'
import {
  listOrganizations, listProfiles, createOrganization, updateOrganization,
  deleteOrganization, setProfileOrganization, setProfileRole, generateCode,
} from '@/lib/org-service'
import type { OrgWithUsage, Profile, ProfileRole } from '@/lib/org-types'

// Platform-owner dashboard: manage companies (codes, seat licenses, features) and
// the users that roll up to them. Real access control is enforced by RLS; the
// isSuperadmin gate here is purely UX (a non-owner is redirected away).
export default function AdminPage() {
  const { t } = useTranslation()
  const router = useRouter()
  const { isSuperadmin, loading: orgLoading } = useOrg()

  const [orgs, setOrgs] = useState<OrgWithUsage[]>([])
  const [profiles, setProfiles] = useState<Profile[]>([])
  const [loading, setLoading] = useState(true)
  const [status, setStatus] = useState<string | null>(null)

  // Create-company form.
  const [newName, setNewName] = useState('')
  const [newCode, setNewCode] = useState('')
  const [newSeats, setNewSeats] = useState('0')
  const [newCalc, setNewCalc] = useState(true)
  // Org library ships flagged-off by default while it rolls out.
  const [newOrgLib, setNewOrgLib] = useState(false)
  const [newAiAssist, setNewAiAssist] = useState(false)

  const refresh = useCallback(async () => {
    if (!supabase) { setLoading(false); return }
    setLoading(true)
    try {
      const [o, p] = await Promise.all([listOrganizations(supabase), listProfiles(supabase)])
      setOrgs(o)
      setProfiles(p)
    } catch (err) {
      setStatus(err instanceof Error ? err.message : 'Failed to load')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (orgLoading) return
    if (!isSuperadmin) { router.replace('/studio'); return }
    refresh()
  }, [orgLoading, isSuperadmin, router, refresh])

  const flash = (msg: string) => { setStatus(msg); setTimeout(() => setStatus(null), 2500) }

  const handleCreate = async () => {
    if (!supabase || !newName.trim() || !newCode.trim()) return
    try {
      await createOrganization(supabase, {
        name: newName.trim(),
        join_code: newCode.trim().toUpperCase(),
        seat_limit: Math.max(0, parseInt(newSeats, 10) || 0),
        features: { calculator: newCalc, orgLibrary: newOrgLib, aiAssist: newAiAssist },
      })
      setNewName(''); setNewCode(''); setNewSeats('0'); setNewCalc(true); setNewOrgLib(false); setNewAiAssist(false)
      flash(t('orgAdmin.created'))
      refresh()
    } catch (err) {
      flash(err instanceof Error ? err.message : 'Error')
    }
  }

  const handleSaveOrg = async (org: OrgWithUsage) => {
    if (!supabase) return
    try {
      await updateOrganization(supabase, org.id, {
        name: org.name,
        join_code: org.join_code.toUpperCase(),
        seat_limit: org.seat_limit,
        features: org.features,
      })
      flash(t('orgAdmin.saved'))
      refresh()
    } catch (err) {
      flash(err instanceof Error ? err.message : 'Error')
    }
  }

  const handleDeleteOrg = async (org: OrgWithUsage) => {
    if (!supabase) return
    if (!confirm(t('orgAdmin.confirmDelete', { name: org.name }))) return
    try {
      await deleteOrganization(supabase, org.id)
      flash(t('orgAdmin.deleted'))
      refresh()
    } catch (err) {
      flash(err instanceof Error ? err.message : 'Error')
    }
  }

  const handleReassign = async (userId: string, orgId: string) => {
    if (!supabase) return
    try {
      await setProfileOrganization(supabase, userId, orgId || null)
      flash(t('orgAdmin.saved'))
      refresh()
    } catch (err) {
      flash(err instanceof Error ? err.message : 'Error')
    }
  }

  const handleRole = async (userId: string, role: ProfileRole) => {
    if (!supabase) return
    try {
      await setProfileRole(supabase, userId, role)
      flash(t('orgAdmin.roleChanged'))
      refresh()
    } catch (err) {
      flash(err instanceof Error ? err.message : 'Error')
    }
  }

  // Mutate a single org in local state (controlled inputs before Save).
  const patchOrg = (id: string, patch: Partial<OrgWithUsage>) =>
    setOrgs((prev) => prev.map((o) => (o.id === id ? { ...o, ...patch } : o)))

  if (orgLoading || loading) {
    return <div style={center}>{t('common.loading')}</div>
  }
  if (!isSuperadmin) return null
  if (!supabase) {
    return <div style={center}>{t('orgAdmin.offline')}</div>
  }

  return (
    <div style={{ maxWidth: 980, margin: '0 auto', padding: '28px 20px 60px', color: 'var(--text)' }}>
      <h1 style={{ fontSize: 24, fontWeight: 800, marginBottom: 4 }}>{t('orgAdmin.title')}</h1>
      <p style={{ color: 'var(--text-muted)', fontSize: 14, marginBottom: 24 }}>{t('orgAdmin.subtitle')}</p>

      {status && (
        <div style={{ ...card, marginBottom: 16, borderColor: 'var(--border)' }}>{status}</div>
      )}

      {/* ── Create company ── */}
      <section style={{ ...card, marginBottom: 28 }}>
        <h2 style={sectionTitle}>{t('orgAdmin.newCompany')}</h2>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'flex-end' }}>
          <Field label={t('orgAdmin.name')}>
            <input style={input} value={newName} onChange={(e) => setNewName(e.target.value)}
              placeholder="Acme Inc." />
          </Field>
          <Field label={t('orgAdmin.code')}>
            <div style={{ display: 'flex', gap: 6 }}>
              <input style={{ ...input, width: 140 }} value={newCode}
                onChange={(e) => setNewCode(e.target.value.toUpperCase())} placeholder="ACME-7Q2K" />
              <button style={ghostBtn} type="button" onClick={() => setNewCode(generateCode(newName))}>
                {t('orgAdmin.generate')}
              </button>
            </div>
          </Field>
          <Field label={t('orgAdmin.seats')}>
            <input style={{ ...input, width: 90 }} type="number" min={0} value={newSeats}
              onChange={(e) => setNewSeats(e.target.value)} />
          </Field>
          <label style={checkboxLabel}>
            <input type="checkbox" checked={newCalc} onChange={(e) => setNewCalc(e.target.checked)} />
            {t('orgAdmin.featureCalculator')}
          </label>
          <label style={checkboxLabel}>
            <input type="checkbox" checked={newOrgLib} onChange={(e) => setNewOrgLib(e.target.checked)} />
            {t('orgAdmin.featureOrgLibrary')}
          </label>
          <label style={checkboxLabel}>
            <input type="checkbox" checked={newAiAssist} onChange={(e) => setNewAiAssist(e.target.checked)} />
            {t('orgAdmin.featureAiAssist')}
          </label>
          <button style={primaryBtn} type="button" onClick={handleCreate}>{t('orgAdmin.create')}</button>
        </div>
      </section>

      {/* ── Companies ── */}
      <section style={{ marginBottom: 28 }}>
        <h2 style={{ ...sectionTitle, marginLeft: 4 }}>{t('orgAdmin.companies')}</h2>
        {orgs.length === 0 && <p style={{ color: 'var(--text-muted)', fontSize: 14 }}>{t('orgAdmin.noCompanies')}</p>}
        {orgs.map((org) => (
          <div key={org.id} style={{ ...card, marginBottom: 12 }}>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'flex-end' }}>
              <Field label={t('orgAdmin.name')}>
                <input style={input} value={org.name}
                  onChange={(e) => patchOrg(org.id, { name: e.target.value })} />
              </Field>
              <Field label={t('orgAdmin.code')}>
                <input style={{ ...input, width: 140 }} value={org.join_code}
                  onChange={(e) => patchOrg(org.id, { join_code: e.target.value.toUpperCase() })} />
              </Field>
              <Field label={t('orgAdmin.seats')}>
                <input style={{ ...input, width: 90 }} type="number" min={0} value={org.seat_limit}
                  onChange={(e) => patchOrg(org.id, { seat_limit: Math.max(0, parseInt(e.target.value, 10) || 0) })} />
              </Field>
              <label style={checkboxLabel}>
                <input type="checkbox" checked={!!org.features.calculator}
                  onChange={(e) => patchOrg(org.id, { features: { ...org.features, calculator: e.target.checked } })} />
                {t('orgAdmin.featureCalculator')}
              </label>
              <label style={checkboxLabel}>
                <input type="checkbox" checked={!!org.features.orgLibrary}
                  onChange={(e) => patchOrg(org.id, { features: { ...org.features, orgLibrary: e.target.checked } })} />
                {t('orgAdmin.featureOrgLibrary')}
              </label>
              <label style={checkboxLabel}>
                <input type="checkbox" checked={!!org.features.aiAssist}
                  onChange={(e) => patchOrg(org.id, { features: { ...org.features, aiAssist: e.target.checked } })} />
                {t('orgAdmin.featureAiAssist')}
              </label>
              <button style={primaryBtn} type="button" onClick={() => handleSaveOrg(org)}>{t('orgAdmin.save')}</button>
              <button style={dangerBtn} type="button" onClick={() => handleDeleteOrg(org)}>{t('orgAdmin.delete')}</button>
            </div>
            <p style={{ color: 'var(--text-muted)', fontSize: 12.5, marginTop: 10 }}>
              {t('orgAdmin.seatsUsage', {
                used: org.member_count,
                limit: org.seat_limit === 0 ? '∞' : org.seat_limit,
              })}
            </p>
          </div>
        ))}
      </section>

      {/* ── Users ── */}
      <section>
        <h2 style={{ ...sectionTitle, marginLeft: 4 }}>{t('orgAdmin.users')}</h2>
        <div style={card}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13.5 }}>
            <thead>
              <tr style={{ textAlign: 'left', color: 'var(--text-muted)' }}>
                <th style={th}>{t('orgAdmin.email')}</th>
                <th style={th}>{t('orgAdmin.role')}</th>
                <th style={th}>{t('orgAdmin.company')}</th>
              </tr>
            </thead>
            <tbody>
              {profiles.map((p) => (
                <tr key={p.id} style={{ borderTop: '1px solid var(--border)' }}>
                  <td style={td}>
                    {p.email ?? p.id.slice(0, 8)}
                    {p.is_superadmin && (
                      <span style={ownerPill}>{t('orgAdmin.owner')}</span>
                    )}
                  </td>
                  <td style={td}>
                    <select style={{ ...input, width: 150 }} value={p.role}
                      disabled={p.is_superadmin}
                      onChange={(e) => handleRole(p.id, e.target.value as ProfileRole)}>
                      <option value="viewer">{t('orgManage.roleViewer')}</option>
                      <option value="creator">{t('orgManage.roleCreator')}</option>
                      <option value="admin">{t('orgManage.roleAdmin')}</option>
                    </select>
                  </td>
                  <td style={td}>
                    <select style={{ ...input, width: 220 }} value={p.organization_id ?? ''}
                      onChange={(e) => handleReassign(p.id, e.target.value)}>
                      <option value="">{t('orgAdmin.noCompany')}</option>
                      {orgs.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
                    </select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  )
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
      <span style={{ fontSize: 11, fontWeight: 700, letterSpacing: '0.06em', textTransform: 'uppercase', color: 'var(--text-muted)' }}>{label}</span>
      {children}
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
const sectionTitle: React.CSSProperties = { fontSize: 15, fontWeight: 700, marginBottom: 14 }
const input: React.CSSProperties = {
  border: '1.5px solid var(--border)', background: 'transparent', color: 'var(--text)',
  borderRadius: 8, padding: '8px 11px', fontSize: 14, outline: 'none',
}
const th: React.CSSProperties = { padding: '6px 8px', fontWeight: 600 }
const td: React.CSSProperties = { padding: '9px 8px', verticalAlign: 'middle' }
const checkboxLabel: React.CSSProperties = {
  display: 'flex', alignItems: 'center', gap: 7, fontSize: 13.5, fontWeight: 600,
  color: 'var(--text)', paddingBottom: 9,
}
const primaryBtn: React.CSSProperties = {
  background: '#FA7A05', color: '#fff', border: 'none', borderRadius: 8,
  padding: '9px 16px', fontWeight: 700, fontSize: 13, cursor: 'pointer',
}
const ghostBtn: React.CSSProperties = {
  background: 'transparent', color: 'var(--text-muted)', border: '1.5px solid var(--border)',
  borderRadius: 8, padding: '8px 12px', fontWeight: 600, fontSize: 13, cursor: 'pointer',
}
const dangerBtn: React.CSSProperties = {
  background: 'transparent', color: '#dc2626', border: '1.5px solid rgba(220,38,38,0.4)',
  borderRadius: 8, padding: '9px 14px', fontWeight: 700, fontSize: 13, cursor: 'pointer',
}
const ownerPill: React.CSSProperties = {
  marginLeft: 8, fontSize: 10.5, fontWeight: 700, color: '#FA7A05',
  border: '1px solid rgba(250,122,5,0.4)', borderRadius: 999, padding: '1px 7px',
}
