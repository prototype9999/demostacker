'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { User } from '@supabase/supabase-js'
import { supabase } from '@/lib/supabase'
import type { Hub, HubBrand, HubContent, HubStat, HubTemplate, HubTextOverride } from '@/lib/studio/hub-types'
import type { BoothButton, BoothButtonTarget } from '@/lib/studio/hub-types'
import { MAX_BOOTH_BUTTONS, MAX_BOOTH_LABEL, flattenItems, flattenQaAssets, flattenQaItems, toDemoEvent, toHubSnapshot } from '@/lib/studio/hub-types'
import { useOrg } from '@/lib/org-context'
import { listAssets, updateAssetDetails } from '@/lib/studio/asset-service'
import { propagateAssetRename, type AssetRenamePatch, type HubPatch } from '@/lib/studio/hub-service'
import { defaultStats, MAX_BAND_ITEMS, MAX_QA_ASSETS, templateDef } from './hub-theme'
import { HubIcons as I } from './hub-icons'
import PreviewChrome, { type PreviewDevice } from './PreviewChrome'
import BoothExperienceView from './BoothExperienceView'
import CollectionPage, { type CollectionEditing } from './CollectionPage'
import type { BoothEditing } from './editor/booth-editing'
import StackPlayerPage from './StackPlayerPage'
import StackLayoutBar from './editor/StackLayoutBar'
import TemplatePanel from './panels/TemplatePanel'
import BoothPanel from './panels/BoothPanel'
import BrandPanel from './panels/BrandPanel'
import ContentPanel from './panels/ContentPanel'
import AddContentPicker, { type NewHubItem } from './AddContentPicker'
import QuestionForm from './QuestionForm'

export type EditorSeg = 'template' | 'brand' | 'content'

const HISTORY_CAP = 50
const AUTOSAVE_MS = 900

function generateId() {
  return Math.random().toString(36).slice(2, 10)
}

/**
 * Stat formatting flags live in page.overrides keyed by index ('stat.2.value'),
 * so adding/removing/reordering stats must re-key them. `map` returns the new
 * index for an old one, or null to drop that stat's overrides.
 */
function remapStatOverrides(
  overrides: Record<string, HubTextOverride> | undefined,
  map: (i: number) => number | null,
): Record<string, HubTextOverride> | undefined {
  if (!overrides) return overrides
  const out: Record<string, HubTextOverride> = {}
  for (const [key, value] of Object.entries(overrides)) {
    const m = /^stat\.(\d+)\.(value|label)$/.exec(key)
    if (!m) {
      out[key] = value
      continue
    }
    const next = map(Number(m[1]))
    if (next !== null) out[`stat.${next}.${m[2]}`] = value
  }
  return out
}

/**
 * The hub editor: sidebar segments (Template / Brand / Content) + a live
 * canvas. Collection hubs get the inline-editable branded page (click-to-edit
 * slots, formatting toolbar); stack hubs get a live player
 * preview driven by the same draft. Whole-draft undo/redo history and a
 * debounced autosave, matching the page this feature replaces.
 */
export default function HubEditor({
  hub,
  user,
  calendarUrl = null,
  initialSeg,
  booth,
  ownStacks = [],
  onSave,
  onPeerHubsPatched,
  onExit,
  onPreview,
  onSegChange,
  onSaveShare,
}: {
  hub: Hub
  user: User | null
  /** The creator's sanitized "Meet me" link (Account → Meet me), if any. */
  calendarUrl?: string | null
  initialSeg: EditorSeg
  /** Exclusive Booth View switch for booth hubs. Lives outside the draft/undo
   *  pipeline — enabling has cross-hub side effects — so it reads the live hub
   *  row, not the draft, and the page shell confirms + persists the change. */
  booth?: { enabled: boolean; busy: boolean; onToggle: () => void }
  /** The owner's active stack hubs — booth landing button targets. */
  ownStacks?: Hub[]
  onSave: (patch: HubPatch) => Promise<void>
  /** A library-backed item rename was written through to OTHER hubs — sync any
   *  in-memory hub lists so a later edit can't save stale content over it. */
  onPeerHubsPatched?: (patches: AssetRenamePatch[]) => void
  onExit: () => void
  onPreview: (seg: EditorSeg) => void
  /** Mirrors the selected tab into the URL so it survives the preview round-trip. */
  onSegChange?: (seg: EditorSeg) => void
  onSaveShare: () => void
}) {
  const { t } = useTranslation()
  const { hasFeature } = useOrg()
  const canRoi = hasFeature('calculator')
  const isCollection = hub.layout === 'collection'
  const isBooth = hub.layout === 'booth'
  // Only collections have a Template segment; booth hubs open on their
  // Landing panel, stacks on Brand.
  const [seg, setSeg] = useState<EditorSeg>(
    initialSeg === 'template' && !isCollection ? (isBooth ? 'content' : 'brand') : initialSeg,
  )
  const changeSeg = (s: EditorSeg) => {
    setSeg(s)
    onSegChange?.(s)
  }
  const [device, setDevice] = useState<PreviewDevice>('desktop')
  const [sel, setSel] = useState<string | null>(null)
  const [focusTopic, setFocusTopic] = useState<{ id: string; nonce: number } | null>(null)
  const [picker, setPicker] = useState<{ open: boolean; topicId: string | null }>({ open: false, topicId: null })
  // CTA slot currently picking a library asset as its link target (null = closed).
  const [assetPick, setAssetPick] = useState<string | null>(null)
  // Q&A entry currently picking an attached asset (null = closed).
  const [qaPick, setQaPick] = useState<string | null>(null)
  // Picking a resource tile for the row under the Q&A accordion.
  const [qaAssetAdd, setQaAssetAdd] = useState(false)
  // Ask-a-question form preview over the canvas (slots editable inside it).
  const [qformOpen, setQformOpen] = useState(false)
  const [saveState, setSaveState] = useState<'saved' | 'saving'>('saved')

  // ── Draft + history (refs drive the data; state drives re-render) ──────────
  const [draft, setDraftState] = useState<Hub>(hub)
  const draftRef = useRef<Hub>(hub)
  const pastRef = useRef<Hub[]>([])
  const futureRef = useRef<Hub[]>([])
  const [, setHistTick] = useState(0)
  const burstRef = useRef<{ key: string; base: Hub } | null>(null)
  const burstTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  const pushPast = useCallback((entry: Hub) => {
    pastRef.current.push(entry)
    if (pastRef.current.length > HISTORY_CAP) pastRef.current.shift()
    futureRef.current = []
    setHistTick((n) => n + 1)
  }, [])

  const flushBurst = useCallback(() => {
    if (burstTimer.current) clearTimeout(burstTimer.current)
    if (burstRef.current) {
      pushPast(burstRef.current.base)
      burstRef.current = null
    }
  }, [pushPast])

  const commitDraft = useCallback(
    (updater: (d: Hub) => Hub, opts?: { coalesceKey?: string }) => {
      const prev = draftRef.current
      const next = updater(prev)
      if (next === prev) return
      if (opts?.coalesceKey) {
        if (burstRef.current?.key !== opts.coalesceKey) {
          flushBurst()
          burstRef.current = { key: opts.coalesceKey, base: prev }
        }
        if (burstTimer.current) clearTimeout(burstTimer.current)
        burstTimer.current = setTimeout(() => {
          if (burstRef.current) {
            pushPast(burstRef.current.base)
            burstRef.current = null
          }
        }, 400)
      } else {
        flushBurst()
        pushPast(prev)
      }
      draftRef.current = next
      setDraftState(next)
    },
    [flushBurst, pushPast],
  )

  const undo = useCallback(() => {
    flushBurst()
    const prev = pastRef.current.pop()
    if (!prev) return
    futureRef.current.unshift(draftRef.current)
    draftRef.current = prev
    setDraftState(prev)
    setHistTick((n) => n + 1)
  }, [flushBurst])

  const redo = useCallback(() => {
    const next = futureRef.current.shift()
    if (!next) return
    pastRef.current.push(draftRef.current)
    draftRef.current = next
    setDraftState(next)
    setHistTick((n) => n + 1)
  }, [])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey) || e.key.toLowerCase() !== 'z') return
      const el = document.activeElement as HTMLElement | null
      if (el && (el.isContentEditable || el.tagName === 'INPUT' || el.tagName === 'TEXTAREA')) return
      e.preventDefault()
      if (e.shiftKey) redo()
      else undo()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [undo, redo])

  // ── Autosave (debounced whole-document, like the page this replaces) ───────
  const patchOf = (d: Hub): HubPatch => ({
    name: d.name,
    content: d.content,
    brand: d.brand,
    page: d.page,
    template: d.template,
  })
  const lastSavedRef = useRef(JSON.stringify(patchOf(hub)))
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    const serialized = JSON.stringify(patchOf(draft))
    if (serialized === lastSavedRef.current) return
    setSaveState('saving')
    if (saveTimer.current) clearTimeout(saveTimer.current)
    saveTimer.current = setTimeout(async () => {
      try {
        await onSave(patchOf(draft))
        lastSavedRef.current = serialized
        setSaveState('saved')
      } catch {
        setSaveState('saving')
      }
    }, AUTOSAVE_MS)
    return () => {
      if (saveTimer.current) clearTimeout(saveTimer.current)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft])

  const flushSave = useCallback(async () => {
    if (saveTimer.current) clearTimeout(saveTimer.current)
    const d = draftRef.current
    const serialized = JSON.stringify(patchOf(d))
    if (serialized !== lastSavedRef.current) {
      try {
        await onSave(patchOf(d))
        lastSavedRef.current = serialized
        setSaveState('saved')
      } catch {}
    }
  }, [onSave])

  const exitWith = (fn: () => void) => async () => {
    await flushSave()
    fn()
  }

  // ── Content / brand / page mutations ───────────────────────────────────────
  const setBrand = useCallback(
    (patch: Partial<HubBrand>, opts?: { coalesceKey?: string }) =>
      commitDraft((d) => ({ ...d, brand: { ...d.brand, ...patch } }), opts),
    [commitDraft],
  )

  const setTemplate = useCallback(
    (template: HubTemplate) => commitDraft((d) => ({ ...d, template })),
    [commitDraft],
  )

  const setContent = useCallback(
    (content: HubContent, opts?: { coalesceKey?: string }) => commitDraft((d) => ({ ...d, content }), opts),
    [commitDraft],
  )

  const addItem = useCallback(
    (item: NewHubItem) => {
      commitDraft((d) => {
        const topics = [...(d.content?.topics ?? [])]
        let idx = picker.topicId ? topics.findIndex((tp) => tp.id === picker.topicId) : -1
        if (idx < 0) {
          // No target topic: fall back to the last one, creating it if needed.
          if (topics.length === 0) {
            topics.push({ id: generateId(), name: t('contentHub.editor.newTopicName'), videos: [] })
          }
          idx = topics.length - 1
        }
        const withId = { ...item, id: generateId() }
        topics[idx] = { ...topics[idx], videos: [...topics[idx].videos, withId] }
        return { ...d, content: { ...d.content, topics } }
      })
    },
    [commitDraft, picker.topicId, t],
  )

  // Live item retitle from the Content sidebar — coalesced per item so a whole
  // typed burst is one undo entry (like the hub name input).
  const renameItem = useCallback(
    (itemId: string, title: string) => {
      commitDraft(
        (d) => ({
          ...d,
          content: {
            ...d.content,
            topics: (d.content?.topics ?? []).map((tp) => ({
              ...tp,
              videos: tp.videos.map((v) => (v.id === itemId ? { ...v, title } : v)),
            })),
            qaAssets: d.content?.qaAssets?.map((v) => (v.id === itemId ? { ...v, title } : v)),
          },
        }),
        { coalesceKey: `item-title-${itemId}` },
      )
    },
    [commitDraft],
  )

  // A committed retitle of a library-backed item writes the name back to the
  // Library and into every other hub embedding the asset, so the name stays
  // one thing across the app. Items added before library_asset_id stamping are
  // resolved by URL. Best-effort and silent: someone else's asset (RLS no-ops
  // the library write) or an offline session just keeps the local rename.
  const syncItemRenameToLibrary = useCallback(
    (itemId: string) => {
      const c = draftRef.current.content
      const item = [...flattenItems(c), ...flattenQaItems(c), ...flattenQaAssets(c)].find((v) => v.id === itemId)
      if (!item || item.source === 'demo' || item.source === 'external') return
      const name = item.title.trim()
      if (!name) return
      void (async () => {
        try {
          let assetId = item.library_asset_id ?? null
          if (!assetId && supabase && user) {
            const assets = await listAssets(supabase, user)
            assetId = assets.find((a) => a.url === item.url)?.id ?? null
          }
          if (!assetId) return
          if (supabase) await updateAssetDetails(supabase, assetId, { name })
          const patched = await propagateAssetRename(supabase, user, { id: assetId, url: item.url }, name, {
            excludeHubId: hub.id,
          })
          if (patched.length > 0) onPeerHubsPatched?.(patched)
        } catch {
          // The hub item is already renamed; the library sync can quietly fail.
        }
      })()
    },
    [user, hub.id, onPeerHubsPatched],
  )

  const addQaEntry = useCallback(
    (topicId: string) => {
      commitDraft((d) => ({
        ...d,
        content: {
          ...d.content,
          topics: (d.content?.topics ?? []).map((tp) =>
            tp.id === topicId
              ? {
                  ...tp,
                  qa: [...(tp.qa ?? []), { id: generateId(), q: t('contentHub.canvas.qaDefaultQ'), a: t('contentHub.canvas.qaDefaultA') }],
                }
              : tp,
          ),
        },
      }))
    },
    [commitDraft, t],
  )

  const attachQaItem = useCallback(
    (entryId: string, item: NewHubItem) => {
      const withId = { ...item, id: generateId() }
      commitDraft((d) => ({
        ...d,
        content: {
          ...d.content,
          topics: (d.content?.topics ?? []).map((tp) => ({
            ...tp,
            qa: (tp.qa ?? []).map((e) => (e.id === entryId ? { ...e, item: withId } : e)),
          })),
        },
      }))
    },
    [commitDraft],
  )

  const addQaSectionAssetItem = useCallback(
    (item: NewHubItem) => {
      commitDraft((d) => {
        const cur = d.content?.qaAssets ?? []
        if (cur.length >= MAX_QA_ASSETS) return d
        return {
          ...d,
          content: { ...d.content, topics: d.content?.topics ?? [], qaAssets: [...cur, { ...item, id: generateId() }] },
        }
      })
    },
    [commitDraft],
  )

  // ── Inline-editing API for the collection canvas ────────────────────────────
  const stats: HubStat[] = draft.page?.stats ?? defaultStats(t)

  const setOverride = useCallback(
    (slot: string, patch: Record<string, unknown>, coalesceKey?: string) => {
      commitDraft(
        (d) => ({
          ...d,
          page: {
            ...d.page,
            overrides: { ...d.page?.overrides, [slot]: { ...d.page?.overrides?.[slot], ...patch } },
          },
        }),
        coalesceKey ? { coalesceKey } : undefined,
      )
    },
    [commitDraft],
  )

  const editing: CollectionEditing & BoothEditing = useMemo(
    () => ({
      sel,
      select: setSel,
      page: draft.page ?? {},
      commitText: (slot, text) => setOverride(slot, { text }),
      toggleFlag: (slot, flag) => {
        const cur = draft.page?.overrides?.[slot]?.[flag]
        setOverride(slot, { [flag]: !cur })
      },
      stepSize: (slot, dir) => {
        const cur = draft.page?.overrides?.[slot]?.sizeDelta ?? 0
        setOverride(slot, { sizeDelta: Math.max(-6, Math.min(6, cur + dir)) }, `size-${slot}`)
      },
      setAlign: (slot, align) => setOverride(slot, { align }),
      // href and action are mutually exclusive: committing a real link clears
      // the action; an empty commit (blurring the untouched link input) only
      // clears the href so it can't silently drop a configured action.
      setHref: (slot, href) => setOverride(slot, href ? { href, action: undefined } : { href: undefined }),
      setAction: (slot, action) => {
        setOverride(slot, action ? { action, href: undefined } : { action: undefined })
        // Show the creator what they just wired the button to.
        if (action === 'question-form') setQformOpen(true)
      },
      hideSlot: (slot) => {
        setOverride(slot, { hidden: true })
        setSel(null)
      },
      calendarUrl,
      pickAsset: (slot) => setAssetPick(slot),
      stats,
      commitStatText: (i, field, text) => {
        commitDraft((d) => {
          const cur = d.page?.stats ?? defaultStats(t)
          const next = cur.map((s, j) => (j === i ? { ...s, [field]: text } : s))
          return { ...d, page: { ...d.page, stats: next } }
        })
      },
      addStat: (kind = 'stat') => {
        commitDraft((d) => {
          const cur = d.page?.stats ?? defaultStats(t)
          if (cur.length >= MAX_BAND_ITEMS) return d
          const item: HubStat =
            kind === 'button'
              ? { value: '', label: t('contentHub.canvas.newButtonLabel'), kind: 'button' }
              : { value: '0%', label: t('contentHub.canvas.newStatLabel') }
          return { ...d, page: { ...d.page, stats: [...cur, item] } }
        })
      },
      removeStat: (i) => {
        setSel(null)
        commitDraft((d) => {
          const cur = d.page?.stats ?? defaultStats(t)
          const next = cur.filter((_, j) => j !== i)
          const overrides = remapStatOverrides(d.page?.overrides, (j) => (j === i ? null : j > i ? j - 1 : j))
          return { ...d, page: { ...d.page, stats: next, overrides } }
        })
      },
      moveStat: (from, to) => {
        setSel(null)
        commitDraft((d) => {
          const cur = d.page?.stats ?? defaultStats(t)
          if (from === to || from < 0 || to < 0 || from >= cur.length || to >= cur.length) return d
          const next = [...cur]
          const [moved] = next.splice(from, 1)
          next.splice(to, 0, moved)
          const overrides = remapStatOverrides(d.page?.overrides, (k) =>
            k === from ? to : from < to && k > from && k <= to ? k - 1 : from > to && k >= to && k < from ? k + 1 : k,
          )
          return { ...d, page: { ...d.page, stats: next, overrides } }
        })
      },
      commitItemText: (itemId, field, text) => {
        commitDraft((d) => ({
          ...d,
          content: {
            ...d.content,
            topics: (d.content?.topics ?? []).map((tp) => ({
              ...tp,
              videos: tp.videos.map((v) => (v.id === itemId ? { ...v, [field === 'title' ? 'title' : 'description']: text } : v)),
            })),
            qaAssets: d.content?.qaAssets?.map((v) => (v.id === itemId ? { ...v, [field === 'title' ? 'title' : 'description']: text } : v)),
          },
        }))
        // Card titles are the asset's name — keep the Library in step.
        if (field === 'title') syncItemRenameToLibrary(itemId)
      },
      removeItem: (itemId) => {
        commitDraft((d) => ({
          ...d,
          content: { ...d.content, topics: (d.content?.topics ?? []).map((tp) => ({ ...tp, videos: tp.videos.filter((v) => v.id !== itemId) })) },
        }))
      },
      openPicker: (topicId = null) => setPicker({ open: true, topicId }),
      addQaEntry,
      removeQaEntry: (entryId) => {
        setSel(null)
        commitDraft((d) => ({
          ...d,
          content: {
            ...d.content,
            topics: (d.content?.topics ?? []).map((tp) => ({ ...tp, qa: (tp.qa ?? []).filter((e) => e.id !== entryId) })),
          },
        }))
      },
      moveQaEntry: (topicId, entryId, dir) => {
        commitDraft((d) => ({
          ...d,
          content: {
            ...d.content,
            topics: (d.content?.topics ?? []).map((tp) => {
              if (tp.id !== topicId) return tp
              const qa = [...(tp.qa ?? [])]
              const i = qa.findIndex((e) => e.id === entryId)
              const j = i + dir
              if (i < 0 || j < 0 || j >= qa.length) return tp
              ;[qa[i], qa[j]] = [qa[j], qa[i]]
              return { ...tp, qa }
            }),
          },
        }))
      },
      commitQaText: (entryId, field, text) => {
        commitDraft((d) => ({
          ...d,
          content: {
            ...d.content,
            topics: (d.content?.topics ?? []).map((tp) => ({
              ...tp,
              qa: (tp.qa ?? []).map((e) => (e.id === entryId ? { ...e, [field]: text } : e)),
            })),
          },
        }))
      },
      setQaSplit: (entryId, ratio) => {
        commitDraft(
          (d) => ({
            ...d,
            content: {
              ...d.content,
              topics: (d.content?.topics ?? []).map((tp) => ({
                ...tp,
                qa: (tp.qa ?? []).map((e) => (e.id === entryId ? { ...e, split: ratio } : e)),
              })),
            },
          }),
          { coalesceKey: `qa-split-${entryId}` },
        )
      },
      addQaSectionAsset: () => setQaAssetAdd(true),
      removeQaSectionAsset: (itemId) => {
        commitDraft((d) => ({
          ...d,
          content: {
            ...d.content,
            topics: d.content?.topics ?? [],
            qaAssets: (d.content?.qaAssets ?? []).filter((v) => v.id !== itemId),
          },
        }))
      },
      moveQaSectionAsset: (from, to) => {
        commitDraft((d) => {
          const cur = d.content?.qaAssets ?? []
          if (from === to || from < 0 || to < 0 || from >= cur.length || to >= cur.length) return d
          const next = [...cur]
          const [moved] = next.splice(from, 1)
          next.splice(to, 0, moved)
          return { ...d, content: { ...d.content, topics: d.content?.topics ?? [], qaAssets: next } }
        })
      },
      attachQaAsset: (entryId) => setQaPick(entryId),
      detachQaAsset: (entryId) => {
        commitDraft((d) => ({
          ...d,
          content: {
            ...d.content,
            topics: (d.content?.topics ?? []).map((tp) => ({
              ...tp,
              qa: (tp.qa ?? []).map((e) => (e.id === entryId ? { ...e, item: undefined } : e)),
            })),
          },
        }))
      },
      // ── Booth landing CTA row (same ops as the Landing panel's list) ────────
      boothButtons: draft.content?.buttons ?? [],
      boothStacks: ownStacks.map((h) => ({ id: h.id, name: h.name })),
      canRoi,
      addBoothButton: (kind) => {
        commitDraft((d) => {
          const cur = d.content?.buttons ?? []
          if (cur.length >= MAX_BOOTH_BUTTONS) return d
          let btn: BoothButton
          if (kind === 'hub') {
            const stack = ownStacks.find((h) => !cur.some((b) => b.hub_id === h.id))
            if (!stack) return d
            btn = { id: generateId(), label: stack.name.slice(0, MAX_BOOTH_LABEL), target: 'hub', hub_id: stack.id }
          } else if (kind === 'roi') {
            btn = { id: generateId(), label: t('landing.calculateRoi'), target: 'roi' }
          } else {
            btn = { id: generateId(), label: t('contentHub.canvas.newButtonLabel'), target: 'url', url: '' }
          }
          return { ...d, content: { ...d.content, topics: d.content?.topics ?? [], buttons: [...cur, btn] } }
        })
      },
      removeBoothButton: (id) => {
        setSel(null)
        commitDraft((d) => {
          // The label's formatting override dies with its button.
          const overrides = { ...d.page?.overrides }
          delete overrides[`booth.btn.${id}.label`]
          return {
            ...d,
            content: { ...d.content, topics: d.content?.topics ?? [], buttons: (d.content?.buttons ?? []).filter((b) => b.id !== id) },
            page: { ...d.page, overrides },
          }
        })
      },
      moveBoothButton: (id, dir) => {
        commitDraft((d) => {
          const cur = [...(d.content?.buttons ?? [])]
          const i = cur.findIndex((b) => b.id === id)
          const j = i + dir
          if (i < 0 || j < 0 || j >= cur.length) return d
          ;[cur[i], cur[j]] = [cur[j], cur[i]]
          return { ...d, content: { ...d.content, topics: d.content?.topics ?? [], buttons: cur } }
        })
      },
      commitBoothButtonLabel: (id, label) => {
        commitDraft((d) => ({
          ...d,
          content: {
            ...d.content,
            topics: d.content?.topics ?? [],
            buttons: (d.content?.buttons ?? []).map((b) => (b.id === id ? { ...b, label: label.slice(0, MAX_BOOTH_LABEL) } : b)),
          },
        }))
      },
      setBoothButtonTarget: (id, value) => {
        commitDraft((d) => ({
          ...d,
          content: {
            ...d.content,
            topics: d.content?.topics ?? [],
            buttons: (d.content?.buttons ?? []).map((b) => {
              if (b.id !== id) return b
              const nb = { ...b }
              if (value.startsWith('hub:')) {
                const hubId = value.slice(4)
                const stack = ownStacks.find((h) => h.id === hubId)
                nb.target = 'hub'
                nb.hub_id = hubId
                delete nb.url
                if (!nb.label.trim() && stack) nb.label = stack.name.slice(0, MAX_BOOTH_LABEL)
              } else {
                nb.target = value as BoothButtonTarget
                delete nb.hub_id
                if (value !== 'url') delete nb.url
                if (value === 'roi' && !nb.label.trim()) nb.label = t('landing.calculateRoi')
              }
              return nb
            }),
          },
        }))
      },
      setBoothButtonUrl: (id, url) => {
        commitDraft((d) => ({
          ...d,
          content: {
            ...d.content,
            topics: d.content?.topics ?? [],
            buttons: (d.content?.buttons ?? []).map((b) => {
              if (b.id !== id) return b
              const nb: BoothButton = { ...b, target: 'url', url }
              delete nb.hub_id
              return nb
            }),
          },
        }))
      },
    }),
    [sel, draft, stats, setOverride, commitDraft, calendarUrl, t, addQaEntry, addQaSectionAssetItem, syncItemRenameToLibrary, ownStacks, canRoi],
  )

  const snapshot = toHubSnapshot(draft)
  const canUndo = pastRef.current.length > 0 || burstRef.current !== null
  const canRedo = futureRef.current.length > 0

  return (
    <div className="page" style={{ flex: 1, minHeight: 0 }}>
      <PreviewChrome
        onBack={exitWith(onExit)}
        backLabel={t('contentHub.editor.exit')}
        left={
          <>
            <span style={{ width: 1, height: 20, background: 'var(--border)' }} />
            <input
              className="edname"
              value={draft.name}
              aria-label={t('contentHub.editor.hubName')}
              onChange={(e) => commitDraft((d) => ({ ...d, name: e.target.value }), { coalesceKey: 'name' })}
            />
            <span className="edbadge">{t('contentHub.editor.editingBadge')}</span>
          </>
        }
        device={isCollection ? device : undefined}
        onDevice={isCollection ? setDevice : undefined}
        actions={
          <>
            <span className="autosave">
              {saveState === 'saved' ? I.checkCircle(15) : null}
              {t(saveState === 'saved' ? 'contentHub.editor.allSaved' : 'contentHub.editor.saving')}
            </span>
            <button className="icsm" title={t('contentHub.editor.undo')} disabled={!canUndo} onClick={undo}>{I.undo()}</button>
            <button className="icsm" title={t('contentHub.editor.redo')} disabled={!canRedo} onClick={redo}>{I.redo()}</button>
            <button className="btn btns" onClick={exitWith(() => onPreview(seg))}>{t('contentHub.editor.preview')}</button>
            <button className="btn btnp" onClick={exitWith(onSaveShare)}>{t('contentHub.editor.saveShare')}</button>
          </>
        }
      />
      <div className="edwrap">
        <aside className="edside">
          <div className="edseg">
            {isCollection && (
              <button className={seg === 'template' ? 'on' : ''} onClick={() => changeSeg('template')}>
                {t('contentHub.editor.segTemplate')}
              </button>
            )}
            <button className={seg === 'brand' ? 'on' : ''} onClick={() => changeSeg('brand')}>
              {t('contentHub.editor.segBrand')}
            </button>
            <button className={seg === 'content' ? 'on' : ''} onClick={() => changeSeg('content')}>
              {t(isBooth ? 'contentHub.editor.segLanding' : 'contentHub.editor.segContent')}
            </button>
          </div>
          <div className="edscroll">
            {seg === 'template' && isCollection && <TemplatePanel template={draft.template} onPick={setTemplate} />}
            {seg === 'brand' && (
              <BrandPanel
                layout={draft.layout}
                brand={draft.brand ?? {}}
                brandName={draft.brand?.brand_name || draft.name}
                page={draft.page ?? {}}
                bandAvailable={!isBooth && templateDef(draft.template).showStats}
                logosAvailable={isCollection && templateDef(draft.template).showLogos}
                user={user}
                onBrand={setBrand}
                onRestoreSlot={(slot) => setOverride(slot, { hidden: false })}
                onPreviewQform={isCollection ? () => setQformOpen(true) : undefined}
              />
            )}
            {seg === 'content' &&
              (isBooth ? (
                <BoothPanel
                  content={draft.content ?? { topics: [] }}
                  page={draft.page ?? {}}
                  ownStacks={ownStacks}
                  booth={booth}
                  user={user}
                  onContent={setContent}
                  onRestoreSlot={(slot) => setOverride(slot, { hidden: false })}
                />
              ) : (
                <ContentPanel
                  content={draft.content ?? { topics: [] }}
                  onContent={setContent}
                  onAddContent={(topicId) => setPicker({ open: true, topicId })}
                  onRenameItem={renameItem}
                  onCommitItemTitle={syncItemRenameToLibrary}
                  onFocusTopic={(id) => setFocusTopic({ id, nonce: Date.now() })}
                  qaEnabled={isCollection}
                  onAddQuestion={addQaEntry}
                  onAttachQa={(entryId) => setQaPick(entryId)}
                />
              ))}
          </div>
        </aside>
        <div className="edstage">
          {draft.layout === 'stack' && (
            <StackLayoutBar brand={draft.brand ?? {}} onBrand={setBrand} device={device} onDevice={setDevice} />
          )}
          <div className="edcanvas" onClick={() => setSel(null)}>
            <div className={`frame ${device === 'mobile' ? 'mobile' : ''} ${isBooth ? 'boothframe' : ''}`}>
              {isCollection ? (
                <CollectionPage snapshot={snapshot} editing={editing} focusTopic={focusTopic} />
              ) : isBooth ? (
                <BoothExperienceView
                  snapshot={snapshot}
                  editing={editing}
                  resolveStack={(id) => {
                    const stack = ownStacks.find((h) => h.id === id)
                    return stack ? toDemoEvent(stack) : null
                  }}
                />
              ) : (
                <StackPlayerPage
                  snapshot={snapshot}
                  mode="guided"
                  viewedKey={`editor-${hub.id}`}
                  presenterName={null}
                  focusTopic={focusTopic}
                />
              )}
            </div>
          </div>
        </div>
      </div>
      {picker.open && (
        <AddContentPicker
          user={user}
          existing={(draft.content?.topics ?? []).flatMap((tp) => tp.videos)}
          itemCount={(draft.content?.topics ?? []).reduce((n, tp) => n + tp.videos.length, 0)}
          topicName={(draft.content?.topics ?? []).find((tp) => tp.id === picker.topicId)?.name ?? null}
          onAdd={addItem}
          onClose={() => setPicker({ open: false, topicId: null })}
        />
      )}
      {assetPick !== null && (
        <AddContentPicker
          user={user}
          pickUrl={(url) => {
            setOverride(assetPick, { href: url, action: undefined })
            setAssetPick(null)
          }}
          onClose={() => setAssetPick(null)}
        />
      )}
      {qaPick !== null && (
        <AddContentPicker
          user={user}
          title={t('contentHub.editor.qaAssetTitle')}
          subtitle={t('contentHub.editor.qaAssetSubtitle')}
          onAdd={(item) => {
            attachQaItem(qaPick, item)
            setQaPick(null)
          }}
          onClose={() => setQaPick(null)}
        />
      )}
      {qformOpen && (
        <QuestionForm
          brand={draft.brand ?? {}}
          page={draft.page ?? {}}
          editing={editing}
          onClose={() => setQformOpen(false)}
        />
      )}
      {qaAssetAdd && (
        <AddContentPicker
          user={user}
          existing={draft.content?.qaAssets ?? []}
          itemCount={draft.content?.qaAssets?.length ?? 0}
          title={t('contentHub.editor.qaAssetsPickerTitle')}
          subtitle={t('contentHub.editor.qaAssetsPickerSubtitle')}
          onAdd={(item) => {
            addQaSectionAssetItem(item)
            // Multi-add until the row is full, then close.
            if ((draftRef.current.content?.qaAssets?.length ?? 0) >= MAX_QA_ASSETS) setQaAssetAdd(false)
          }}
          onClose={() => setQaAssetAdd(false)}
        />
      )}
    </div>
  )
}
