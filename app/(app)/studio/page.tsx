'use client'

import { useEffect } from 'react'
import { useRouter } from 'next/navigation'

// Studio landing → straight to "My Demos".
export default function StudioIndex() {
  const router = useRouter()
  useEffect(() => {
    router.replace('/studio/demos')
  }, [router])
  return null
}
