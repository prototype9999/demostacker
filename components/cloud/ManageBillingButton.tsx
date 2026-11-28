'use client'

import { useState } from 'react'
import { useOrg } from '@/lib/org-context'
import { isCloudEdition } from '@/lib/edition'
import { billingAuthHeaders } from '@/lib/billing/client-auth-header'

/** Opens Stripe Customer Portal for the current org (Cloud only). */
export default function ManageBillingButton() {
  const { organization, canManageOrg } = useOrg()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  if (!isCloudEdition() || !canManageOrg || !organization?.id) return null

  const openPortal = async () => {
    setBusy(true)
    setError(null)
    try {
      const res = await fetch('/api/billing/portal', {
        method: 'POST',
        headers: await billingAuthHeaders(),
        body: JSON.stringify({ organizationId: organization.id }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Portal unavailable')
      if (data.url) window.location.href = data.url as string
      else throw new Error('No portal URL')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Portal error')
      setBusy(false)
    }
  }

  return (
    <div style={{ display: 'inline-flex', flexDirection: 'column', gap: 4 }}>
      <button
        type="button"
        onClick={openPortal}
        disabled={busy}
        style={{
          padding: '8px 14px',
          borderRadius: 8,
          border: '1px solid var(--border, #e5e7eb)',
          background: 'var(--surface, #fff)',
          fontWeight: 600,
          fontSize: 13,
          cursor: 'pointer',
        }}
      >
        {busy ? 'Opening…' : 'Manage billing'}
      </button>
      {error && <span style={{ color: '#b91c1c', fontSize: 12 }}>{error}</span>}
    </div>
  )
}
