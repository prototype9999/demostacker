'use client'

import { useTranslation } from 'react-i18next'
import { Card, CardHead, Field, FieldBox, Grid2, SettingRow, SoonSelect, Toggle } from './ui'

// GENERAL tab — organization profile (name is editable & saved via the header
// "Save changes" button; other fields are display-only or (soon)) plus org-wide
// demo & sharing defaults, which have no enforcement backend yet → all (soon).

const BuildingIcon = (
  <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M3 21h18M5 21V7l7-4 7 4v14M9 9h.01M9 13h.01M9 17h.01M15 9h.01M15 13h.01M15 17h.01" /></svg>
)
const GlobeIcon = (
  <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="9" /><path d="M2 12h20M12 3c2.5 2.6 2.5 15.4 0 18M12 3c-2.5 2.6-2.5 15.4 0 18" /></svg>
)

export default function GeneralTab({
  name, onNameChange, joinCode,
}: { name: string; onNameChange: (v: string) => void; joinCode: string | null }) {
  const { t } = useTranslation()
  const slug = (joinCode || 'your-org').toLowerCase()

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <Card>
        <CardHead icon={BuildingIcon} title={t('orgManage.profileTitle')} desc={t('orgManage.profileDesc')} />
        <div style={{ padding: '6px 24px 24px' }}>
          <Grid2>
            <Field label={t('orgManage.fieldName')}>
              <input
                className="input"
                value={name}
                onChange={(e) => onNameChange(e.target.value)}
                placeholder={t('orgManage.fieldName')}
              />
            </Field>
            <Field label={t('orgManage.fieldWorkspaceUrl')}>
              <FieldBox mono>
                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  <span style={{ color: 'var(--text-dim)' }}>app.demostacker.com/</span>
                  <span>{slug}</span>
                </span>
              </FieldBox>
            </Field>
            <Field label={t('orgManage.fieldIndustry')} soon>
              <SoonSelect value={t('orgManage.industrySaas')} />
            </Field>
            <Field label={t('orgManage.fieldTimezone')} soon>
              <SoonSelect value={t('orgManage.timezoneEastern')} />
            </Field>
          </Grid2>
        </div>
      </Card>

      <Card>
        <CardHead icon={GlobeIcon} title={t('orgManage.sharingTitle')} desc={t('orgManage.sharingDesc')} />
        <SettingRow
          soon
          title={t('orgManage.sharePublicTitle')}
          desc={t('orgManage.sharePublicDesc')}
          control={<Toggle checked disabled ariaLabel={t('orgManage.sharePublicTitle')} />}
        />
        <SettingRow
          soon
          title={t('orgManage.shareEmailTitle')}
          desc={t('orgManage.shareEmailDesc')}
          control={<Toggle checked disabled ariaLabel={t('orgManage.shareEmailTitle')} />}
        />
        <SettingRow
          soon
          title={t('orgManage.shareIpTitle')}
          desc={t('orgManage.shareIpDesc')}
          control={<Toggle checked={false} disabled ariaLabel={t('orgManage.shareIpTitle')} />}
        />
        <SettingRow
          soon
          title={t('orgManage.shareExpiryTitle')}
          desc={t('orgManage.shareExpiryDesc')}
          control={<SoonSelect value={t('orgManage.expiry30')} style={{ width: 170 }} />}
        />
      </Card>
    </div>
  )
}
