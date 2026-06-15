'use client'

import { useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { useOrg } from '@/lib/org-context'

// Studio landing → "My Demos" for creators/admins, "Content Stacks" for viewers
// (who don't have a Demos tab).
export default function StudioIndex() {
  const router = useRouter()
  const { canCreate, loading } = useOrg()
  useEffect(() => {
    if (loading) return
    router.replace(canCreate ? '/studio/demos' : '/studio/content')
  }, [router, canCreate, loading])
  return null
}
