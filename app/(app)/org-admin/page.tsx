'use client'

import { useCallback, useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { useTranslation } from 'react-i18next'
import { supabase } from '@/lib/supabase'
import { useOrg } from '@/lib/org-context'
import { renameOrganization } from '@/lib/org-service'
import { listOrgUsers, type OrgMemberFull } from '@/lib/studio/org-admin-service'
import SegmentedNav from '@/components/ui/SegmentedNav'
import GeneralTab from '@/components/org-admin/GeneralTab'
import MembersTab from '@/components/org-admin/MembersTab'
import BrandingTab from '@/components/org-admin/BrandingTab'
import SecurityTab from '@/components/org-admin/SecurityTab'
import UsageTab from '@/components/org-admin/UsageTab'

type Tab = 'general' | 'members' | 'branding' | 'security' | 'usage'

function orgInitials(name: string): string {
  return (name.trim().split(/\s+/).slice(0, 2).map((w) => w[0] || '').join('') || 'O').toUpperCase()
}

// Org Admin: an admin-tier member (or the platform owner) manages their own
// organization — profile, members, branding, security and usage. The canManageOrg
// gate here is purely UX; real enforcement lives in RLS + the SECURITY DEFINER RPCs
// / invite-user edge function. Member management and branding are wired to the
// backend; not-yet-available features render greyed-out with a (soon) badge.
export default function OrgAdminPage() {
  const { t } = useTranslation()
  const router = useRouter()
  const { canManageOrg, loading: orgLoading, organization, refreshProfile } = useOrg()

  const [tab, setTab] = useState<Tab>('general')
  const [members, setMembers] = useState<OrgMemberFull[]>([])
  const [selfId, setSelfId] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [status, setStatus] = useState<string | null>(null)

  const [name, setName] = useState('')
  const [savingName, setSavingName] = useState(false)

  const flash = useCallback((msg: string) => {
    setStatus(msg)
    setTimeout(() => setStatus(null), 2500)
  }, [])

  const refresh = useCallback(async () => {
    if (!supabase) { setLoading(false); return }
    setLoading(true)
    try {
      setMembers(await listOrgUsers(supabase))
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

  // Keep the editable name in sync with the loaded org (until the admin edits it).
  useEffect(() => { setName(organization?.name ?? '') }, [organization?.name])

  const onMutate = (id: string, patch: Partial<OrgMemberFull>) =>
    setMembers((list) => list.map((m) => (m.id === id ? { ...m, ...patch } : m)))

  const nameDirty = !!organization && name.trim() !== '' && name.trim() !== organization.name
  const handleSaveName = async () => {
    if (!supabase || !nameDirty) return
    setSavingName(true)
    try {
      await renameOrganization(supabase, name.trim())
      refreshProfile() // re-read org so the banner + header update
      flash(t('orgManage.saved'))
    } catch (err) {
      flash(err instanceof Error ? err.message : 'Error')
    } finally {
      setSavingName(false)
    }
  }

  if (orgLoading || loading) {
    return <div style={center}>{t('common.loading')}</div>
  }
  if (!canManageOrg) return null
  if (!supabase) {
    return <div style={center}>{t('orgManage.offline')}</div>
  }

  const tabs = [
    { key: 'general', label: t('orgManage.tabGeneral'), onSelect: () => setTab('general') },
    { key: 'members', label: t('orgManage.tabMembers'), onSelect: () => setTab('members') },
    { key: 'branding', label: t('orgManage.tabBranding'), onSelect: () => setTab('branding') },
    { key: 'security', label: t('orgManage.tabSecurity'), onSelect: () => setTab('security') },
    { key: 'usage', label: t('orgManage.tabUsage'), onSelect: () => setTab('usage') },
  ]

  return (
    <div className="cs-app" style={{ maxWidth: 1120, margin: '0 auto', padding: '30px 32px 100px', color: 'var(--text)' }}>
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 16, flexWrap: 'wrap', marginBottom: 24 }}>
        <div style={{ width: 54, height: 54, borderRadius: 14, display: 'grid', placeItems: 'center', color: '#fff', fontSize: 18, fontWeight: 800, letterSpacing: '-0.02em', flexShrink: 0, background: 'linear-gradient(150deg,#FA7A05,#E86A00)', boxShadow: 'var(--sh-primary)' }}>
          {orgInitials(organization?.name || 'Org')}
        </div>
        <div>
          <span style={{ fontSize: 11, fontWeight: 800, letterSpacing: '0.10em', textTransform: 'uppercase', color: 'var(--text-dim)' }}>
            {t('orgManage.eyebrow')}
          </span>
          <h1 style={{ fontSize: 27, fontWeight: 800, letterSpacing: '-0.03em', margin: '5px 0 0' }}>{organization?.name}</h1>
        </div>
        <div style={{ flex: 1 }} />
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <button className="btn btn-ghost" type="button" disabled title={t('orgManage.soon')}>
            {t('orgManage.viewAsMember')}
          </button>
          {tab === 'general' && (
            <button className="btn btn-primary" type="button" onClick={handleSaveName} disabled={!nameDirty || savingName}>
              {t('orgManage.saveChanges')}
            </button>
          )}
        </div>
      </div>

      <div style={{ marginBottom: 26 }}>
        <SegmentedNav items={tabs} activeKey={tab} size="md" ariaLabel={t('orgManage.eyebrow')} />
      </div>

      {status && (
        <div style={{ marginBottom: 18, padding: '12px 16px', borderRadius: 'var(--r-md)', background: 'var(--primary-soft)', color: 'var(--primary-ink)', fontSize: 13.5, fontWeight: 600 }}>
          {status}
        </div>
      )}

      {tab === 'general' && (
        <GeneralTab name={name} onNameChange={setName} joinCode={organization?.join_code ?? null} />
      )}
      {tab === 'members' && (
        <MembersTab
          members={members}
          selfId={selfId}
          onRefresh={refresh}
          onMutate={onMutate}
          flash={flash}
          orgName={organization?.name ?? null}
        />
      )}
      {tab === 'branding' && <BrandingTab organization={organization} flash={flash} />}
      {tab === 'security' && <SecurityTab />}
      {tab === 'usage' && <UsageTab members={members} organization={organization} />}
    </div>
  )
}

const center: React.CSSProperties = {
  height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center',
  color: 'var(--text-muted)', fontSize: 14,
}
