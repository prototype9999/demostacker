'use client'

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import type { User } from '@supabase/supabase-js'
import { supabase } from '@/lib/supabase'
import {
  type AppNotification,
  listNotifications,
  markRead as markReadSvc,
  markAllRead as markAllReadSvc,
} from '@/lib/notifications-service'

// Drives the in-app notification bell. Follows the OrgProvider pattern: resolve the
// signed-in user via getUser + onAuthStateChange, then poll the inbox on an interval
// and whenever the tab regains focus. A Realtime INSERT subscription makes new rows
// (e.g. first-open alerts) appear instantly; the poll remains the guaranteed path
// when Realtime is unavailable. Degrades to empty/no-op when Supabase is unconfigured.

const POLL_MS = 45_000

interface NotificationsContextValue {
  notifications: AppNotification[]
  unreadCount: number
  loading: boolean
  refresh: () => Promise<void>
  markRead: (id: string) => Promise<void>
  markAllRead: () => Promise<void>
}

const NotificationsContext = createContext<NotificationsContextValue>({
  notifications: [],
  unreadCount: 0,
  loading: true,
  refresh: async () => {},
  markRead: async () => {},
  markAllRead: async () => {},
})

export function useNotifications(): NotificationsContextValue {
  return useContext(NotificationsContext)
}

export function NotificationsProvider({ children }: { children: ReactNode }) {
  const [notifications, setNotifications] = useState<AppNotification[]>([])
  const [loading, setLoading] = useState(true)
  const userRef = useRef<User | null>(null)

  const refresh = useCallback(async () => {
    const user = userRef.current
    if (!supabase || !user) {
      setNotifications([])
      setLoading(false)
      return
    }
    const list = await listNotifications(supabase, user)
    setNotifications(list)
    setLoading(false)
  }, [])

  useEffect(() => {
    if (!supabase) {
      setLoading(false)
      return
    }
    let cancelled = false
    let interval: ReturnType<typeof setInterval> | null = null
    let channel: ReturnType<NonNullable<typeof supabase>['channel']> | null = null

    const startPolling = () => {
      if (interval) clearInterval(interval)
      interval = setInterval(() => { void refresh() }, POLL_MS)
    }

    const stopRealtime = () => {
      if (channel && supabase) void supabase.removeChannel(channel)
      channel = null
    }

    // Instant delivery for new rows; failures are silent — the poll still runs.
    const startRealtime = (userId: string) => {
      if (!supabase) return
      stopRealtime()
      try {
        channel = supabase
          .channel(`notifications-${userId}`)
          .on(
            'postgres_changes',
            { event: 'INSERT', schema: 'public', table: 'notifications', filter: `user_id=eq.${userId}` },
            (payload) => {
              const row = payload.new as AppNotification
              setNotifications((prev) => (prev.some((n) => n.id === row.id) ? prev : [row, ...prev]))
            },
          )
          .subscribe()
      } catch {
        channel = null
      }
    }

    const onUser = (user: User | null) => {
      userRef.current = user
      if (cancelled) return
      if (user) {
        void refresh()
        startPolling()
        startRealtime(user.id)
      } else {
        setNotifications([])
        setLoading(false)
        if (interval) clearInterval(interval)
        stopRealtime()
      }
    }

    supabase.auth.getUser().then(({ data }) => onUser(data.user ?? null))
    const { data: sub } = supabase.auth.onAuthStateChange((_e, session) => onUser(session?.user ?? null))

    const onVisible = () => {
      if (document.visibilityState === 'visible') void refresh()
    }
    window.addEventListener('focus', onVisible)
    document.addEventListener('visibilitychange', onVisible)

    return () => {
      cancelled = true
      sub.subscription.unsubscribe()
      if (interval) clearInterval(interval)
      stopRealtime()
      window.removeEventListener('focus', onVisible)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [refresh])

  const markRead = useCallback(async (id: string) => {
    setNotifications((prev) =>
      prev.map((n) => (n.id === id && !n.read_at ? { ...n, read_at: new Date().toISOString() } : n)),
    )
    await markReadSvc(supabase, [id])
  }, [])

  const markAllRead = useCallback(async () => {
    const now = new Date().toISOString()
    setNotifications((prev) => prev.map((n) => (n.read_at ? n : { ...n, read_at: now })))
    await markAllReadSvc(supabase)
  }, [])

  const unreadCount = notifications.reduce((n, x) => (x.read_at ? n : n + 1), 0)

  return (
    <NotificationsContext.Provider
      value={{ notifications, unreadCount, loading, refresh, markRead, markAllRead }}
    >
      {children}
    </NotificationsContext.Provider>
  )
}
