'use client'

import { useTranslation } from 'react-i18next'
import MosaicCalculator from '@/components/MosaicCalculator'
import { useOrg } from '@/lib/org-context'

export default function CalculatorPage() {
  const { t } = useTranslation()
  const { hasFeature, loading } = useOrg()

  // The ROI Calculator is a per-organization feature. Block direct-URL access for
  // workspaces that don't have it enabled (the owner always passes via hasFeature).
  if (loading) {
    return (
      <div
        style={{
          height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center',
          color: 'var(--text-muted)', fontSize: 14,
        }}
      >
        {t('common.loading')}
      </div>
    )
  }

  if (!hasFeature('calculator')) {
    return (
      <div
        style={{
          height: '100%', display: 'flex', flexDirection: 'column', gap: 8,
          alignItems: 'center', justifyContent: 'center', textAlign: 'center',
          padding: 24, color: 'var(--text-muted)',
        }}
      >
        <p style={{ fontSize: 16, fontWeight: 600 }}>{t('calculator.notAvailableTitle')}</p>
        <p style={{ fontSize: 14, maxWidth: 420 }}>{t('calculator.notAvailable')}</p>
      </div>
    )
  }

  return <MosaicCalculator />
}
