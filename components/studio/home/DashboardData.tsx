'use client'

import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import { supabase } from '@/lib/supabase'
import { getOverviewAnalytics } from '@/lib/studio/analytics-service'
import type { ShareAnalytics } from '@/lib/studio/share-types'
import { useStudioAuth } from '@/components/studio/StudioAuthGate'

interface DashboardDataValue {
  data: ShareAnalytics | null
  loading: boolean
  refresh: () => void
}

const DashboardDataContext = createContext<DashboardDataValue>({
  data: null,
  loading: true,
  refresh: () => {},
})

/** One 7-day analytics load for the Studio rail badge and the home page. */
export function DashboardDataProvider({ children }: { children: ReactNode }) {
  const { user } = useStudioAuth()
  const [data, setData] = useState<ShareAnalytics | null>(null)
  const [loading, setLoading] = useState(true)

  const refresh = useCallback(() => {
    if (!supabase || !user) {
      setData(null)
      setLoading(false)
      return
    }
    setLoading(true)
    getOverviewAnalytics(supabase, user, '7d')
      .then(setData)
      .catch(() => setData(null))
      .finally(() => setLoading(false))
  }, [user])

  useEffect(() => { refresh() }, [refresh])

  return (
    <DashboardDataContext.Provider value={{ data, loading, refresh }}>
      {children}
    </DashboardDataContext.Provider>
  )
}

export function useDashboardData(): DashboardDataValue {
  return useContext(DashboardDataContext)
}
