'use client'

import { useTranslation } from 'react-i18next'
import type { ShareEvent, ShareVisit } from '@/lib/studio/share-types'
import { formatClock } from '@/lib/studio/analytics-service'

export interface TimelineEntry {
  offsetMs: number
  kind: 'open' | 'return' | 'item' | 'progress' | 'download' | 'cta' | 'lead' | 'complete' | 'step' | 'left'
  text: string
  sub?: string
  /** Watch percentage for progress entries (renders a small bar). */
  pct?: number
}

function hostnameOf(href?: string): string | null {
  if (!href) return null
  try {
    return new URL(href).hostname
  } catch {
    return href
  }
}

/**
 * Reconstruct the ordered "what they did" steps of one visit from its raw
 * events. Heartbeats only feed durations and collapse away; item_progress
 * milestones collapse to the max percentage per item.
 */
export function buildTimeline(
  visit: ShareVisit,
  isInvite: boolean,
  t: (k: string, o?: Record<string, unknown>) => string,
): TimelineEntry[] {
  const start = Date.parse(visit.startedAt)
  const offset = (e: ShareEvent) => Math.max((e.created_at ? Date.parse(e.created_at) : start) - start, 0)
  const entries: TimelineEntry[] = []
  const progressByItem = new Map<string, TimelineEntry>()

  for (const e of visit.events) {
    const title = e.item_title ?? e.item_id ?? ''
    switch (e.event_type) {
      case 'open':
        entries.push({ offsetMs: offset(e), kind: 'open', text: isInvite ? t('share.tlOpenedViaEmail') : t('share.tlOpened') })
        break
      case 'return':
        entries.push({ offsetMs: offset(e), kind: 'return', text: t('share.tlReturned') })
        break
      case 'item_open':
        entries.push({
          offsetMs: offset(e),
          kind: 'item',
          text: t('share.tlViewedItem', { title }),
          sub: e.meta?.topic_name ? t('share.tlClickedTopic', { topic: e.meta.topic_name }) : undefined,
        })
        break
      case 'item_progress': {
        const pct = e.meta?.pct ?? 0
        const key = e.item_id ?? title
        const existing = progressByItem.get(key)
        if (existing) {
          if (pct > (existing.pct ?? 0)) {
            existing.pct = pct
            existing.text = t('share.tlWatchedPct', { title, pct })
          }
        } else {
          const entry: TimelineEntry = {
            offsetMs: offset(e),
            kind: 'progress',
            text: t('share.tlWatchedPct', { title, pct }),
            pct,
          }
          progressByItem.set(key, entry)
          entries.push(entry)
        }
        break
      }
      case 'download':
        entries.push({ offsetMs: offset(e), kind: 'download', text: t('share.tlDownloaded', { title }) })
        break
      case 'cta_click':
        entries.push({
          offsetMs: offset(e),
          kind: 'cta',
          text: t('share.tlCtaClick', { label: e.meta?.slot ?? hostnameOf(e.meta?.href) ?? '' }),
        })
        break
      case 'lead_capture':
        entries.push({ offsetMs: offset(e), kind: 'lead', text: t('share.tlLeadCapture') })
        break
      case 'question_submit':
        entries.push({ offsetMs: offset(e), kind: 'cta', text: t('share.tlQuestionSubmit') })
        break
      case 'complete':
        entries.push({ offsetMs: offset(e), kind: 'complete', text: t('share.tlCompleted') })
        break
      case 'step_view':
        // Heartbeats (duration > 0) only accrue watch time; explicit step
        // changes (legacy demo players) become timeline steps.
        if (!e.duration_ms && e.step_index != null && !e.item_id) {
          entries.push({ offsetMs: offset(e), kind: 'step', text: t('share.tlViewedStep', { n: e.step_index }) })
        }
        break
    }
  }

  entries.sort((a, b) => a.offsetMs - b.offsetMs)
  const endOffset = Math.max(visit.durationMs, entries.length ? entries[entries.length - 1].offsetMs : 0)
  entries.push({ offsetMs: endOffset, kind: 'left', text: t('share.tlLeft') })
  return entries
}

/** Dot colors for timeline rails, by entry kind. */
export function entryDotColor(kind: TimelineEntry['kind']): string {
  switch (kind) {
    case 'open':
    case 'return':
      return 'var(--green)'
    case 'item':
    case 'step':
      return 'var(--teal)'
    case 'download':
    case 'lead':
      return 'var(--coral)'
    case 'left':
      return 'var(--text-dim)'
    default:
      return 'var(--primary)'
  }
}

/** The numbered step-by-step list in the viewer-session view. */
export default function VisitTimeline({ entries }: { entries: TimelineEntry[] }) {
  const { t } = useTranslation()
  if (entries.length === 0) {
    return <p style={{ margin: 0, fontSize: 13, color: 'var(--text-muted)' }}>{t('share.timelineEmpty')}</p>
  }
  return (
    <div>
      {entries.map((entry, i) => {
        const last = i === entries.length - 1
        const highlight = entry.kind === 'progress'
        return (
          <div
            key={i}
            style={{
              display: 'flex', alignItems: 'flex-start', gap: 13, padding: '12px 0',
              borderBottom: last ? 'none' : '1px solid var(--border)',
            }}
          >
            <span
              className="mono"
              style={{
                width: 24, height: 24, borderRadius: 7, flexShrink: 0, display: 'grid', placeItems: 'center',
                background: highlight ? 'var(--primary-soft)' : 'var(--surface-hover)',
                color: highlight ? 'var(--primary-ink)' : 'var(--text-muted)',
                fontSize: 11, fontWeight: 800,
              }}
            >
              {i + 1}
            </span>
            <div style={{ flex: 1, minWidth: 0 }}>
              <span className="mono" style={{ fontSize: 11, color: 'var(--text-dim)' }}>{formatClock(entry.offsetMs)}</span>
              <div style={{ fontSize: 13, fontWeight: 600, color: entry.kind === 'left' ? 'var(--text-muted)' : undefined }}>
                {entry.text}
              </div>
              {entry.sub && <div style={{ fontSize: 11.5, color: 'var(--text-dim)', marginTop: 1 }}>{entry.sub}</div>}
              {entry.pct != null && (
                <div style={{ maxWidth: 280, height: 9, borderRadius: 9, background: 'var(--surface-hover)', overflow: 'hidden', marginTop: 8 }}>
                  <span
                    style={{
                      display: 'block', height: '100%', borderRadius: 9, width: `${entry.pct}%`,
                      background: 'linear-gradient(90deg, var(--primary), var(--primary-strong))',
                    }}
                  />
                </div>
              )}
            </div>
          </div>
        )
      })}
    </div>
  )
}
