'use client'

import { useTranslation } from 'react-i18next'
import { Card, CardHead, Field, FieldBox, Grid2, SettingRow, SoonSelect, Toggle } from './ui'

// SSO & SECURITY tab — none of this is wired to a backend yet, so the whole tab is
// rendered to match the design but greyed-out with (soon) badges. The SSO config
// form is shown collapsed/disabled so admins can preview what's coming.

const ShieldIcon = (
  <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M21 2 12 6 3 2v9c0 5 3.8 8.5 9 11 5.2-2.5 9-6 9-11Z" /><path d="m9 12 2 2 4-4" /></svg>
)
const LockIcon = (
  <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><rect x="4" y="11" width="16" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4" /></svg>
)

export default function SecurityTab() {
  const { t } = useTranslation()
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <Card>
        <CardHead icon={ShieldIcon} title={t('orgManage.ssoTitle')} desc={t('orgManage.ssoDesc')} />
        <SettingRow
          first
          soon
          title={t('orgManage.ssoSamlTitle')}
          desc={t('orgManage.ssoSamlDesc')}
          control={<Toggle checked={false} disabled ariaLabel={t('orgManage.ssoSamlTitle')} />}
        />
        {/* Disabled preview of the IdP config so admins can see what SSO will need. */}
        <div style={{ padding: '18px 24px 22px', borderTop: '1px solid var(--border)', background: 'var(--surface)', opacity: 0.55 }}>
          <Grid2 style={{ gap: 16 }}>
            <Field label={t('orgManage.ssoAcsUrl')}>
              <FieldBox mono><span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>https://app.demostacker.com/sso/acs</span></FieldBox>
            </Field>
            <Field label={t('orgManage.ssoEntityId')}>
              <FieldBox mono><span>demostacker-org</span></FieldBox>
            </Field>
            <Field label={t('orgManage.ssoMetadataUrl')} style={{ gridColumn: '1 / -1' }}>
              <FieldBox mono><span style={{ color: 'var(--text-dim)' }}>https://login.okta.com/app/…/metadata</span></FieldBox>
            </Field>
          </Grid2>
        </div>
      </Card>

      <Card>
        <CardHead icon={LockIcon} title={t('orgManage.authTitle')} desc={t('orgManage.authDesc')} />
        <SettingRow
          first
          soon
          title={t('orgManage.twofaTitle')}
          desc={t('orgManage.twofaDesc')}
          control={<Toggle checked={false} disabled ariaLabel={t('orgManage.twofaTitle')} />}
        />
        <SettingRow
          soon
          title={t('orgManage.revealTitle')}
          desc={t('orgManage.revealDesc')}
          control={<Toggle checked disabled ariaLabel={t('orgManage.revealTitle')} />}
        />
        <SettingRow
          soon
          title={t('orgManage.idleTitle')}
          desc={t('orgManage.idleDesc')}
          control={<Toggle checked={false} disabled ariaLabel={t('orgManage.idleTitle')} />}
        />
        <SettingRow
          soon
          title={t('orgManage.sessionTitle')}
          desc={t('orgManage.sessionDesc')}
          control={<SoonSelect value={t('orgManage.session7')} style={{ width: 170 }} />}
        />
      </Card>
    </div>
  )
}
