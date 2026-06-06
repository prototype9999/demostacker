'use client'

import { useEffect } from 'react'
import { useRouter } from 'next/navigation'

// The content manager moved into the Studio workspace at /studio/content.
// This stub keeps the legacy /admin URL (and /login?redirect=/admin) working.
export default function AdminRedirect() {
  const router = useRouter()

  useEffect(() => {
    router.replace('/studio/content')
  }, [router])

  return (
    <div
      style={{
        height: '100%',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: 'var(--bg)',
        color: 'var(--text-muted)',
        fontSize: 14,
      }}
    >
      Redirecting to Studio…
    </div>
  )
}
