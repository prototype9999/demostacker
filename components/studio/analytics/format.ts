'use client'

import { useCallback } from 'react'
import { useTranslation } from 'react-i18next'
import type { ShareGateMode, ShareTargetKind } from '@/lib/studio/share-types'

// Locale-aware display helpers shared by the Analytics views.

type T = (k: string, o?: Record<string, unknown>) => string

export function kindLabel(kind: ShareTargetKind, t: T): string {
  if (kind === 'hub') return t('share.kindHub')
  if (kind === 'stack') return t('share.kindStack')
  return t('share.kindDemo')
}

export function gateLabels(t: T): Record<ShareGateMode, string> {
  return {
    none: t('share.gateChipNone'),
    email: t('share.gateChipEmail'),
    name_email: t('share.gateChipNameEmail'),
  }
}

/** "Jul 8" / "Jul 8, 09:14" in the active locale; '—' when absent. */
export function useFmtDate(): (iso?: string | null, withTime?: boolean) => string {
  const { i18n } = useTranslation()
  return useCallback(
    (iso?: string | null, withTime = false) => {
      if (!iso) return '—'
      try {
        return new Date(iso).toLocaleDateString(i18n.language, {
          month: 'short',
          day: 'numeric',
          ...(withTime ? { hour: '2-digit', minute: '2-digit' } : {}),
        })
      } catch {
        return '—'
      }
    },
    [i18n.language],
  )
}

/** Relative "2h ago" labels reusing the notifications time strings. */
export function useTimeAgo(): (iso?: string | null) => string {
  const { t } = useTranslation()
  return useCallback(
    (iso?: string | null) => {
      if (!iso) return '—'
      const diff = Date.now() - Date.parse(iso)
      const m = Math.floor(diff / 60000)
      if (m < 1) return t('notifications.justNow')
      if (m < 60) return t('notifications.minutesAgo', { count: m })
      const h = Math.floor(m / 60)
      if (h < 24) return t('notifications.hoursAgo', { count: h })
      const d = Math.floor(h / 24)
      return t('notifications.daysAgo', { count: d })
    },
    [t],
  )
}
