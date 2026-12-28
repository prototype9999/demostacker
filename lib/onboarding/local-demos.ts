import type { DemoListItem, DemoWithSteps } from '@/lib/studio/types'
import { SAMPLE_TAG } from './sample-catalog'

const KEY = 'demostacker_local_demos'

function readAll(): DemoWithSteps[] {
  try {
    const raw = localStorage.getItem(KEY)
    if (raw) return JSON.parse(raw) as DemoWithSteps[]
  } catch {}
  return []
}

function writeAll(rows: DemoWithSteps[]): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(rows))
  } catch {}
}

export function listLocalDemos(): DemoListItem[] {
  return readAll().map((d) => ({
    ...d,
    cover: d.steps[0]?.image_url,
    stepCount: d.steps.length,
  }))
}

export function getLocalDemo(id: string): DemoWithSteps | null {
  return readAll().find((d) => d.id === id) ?? null
}

export function upsertLocalDemo(demo: DemoWithSteps): void {
  const rows = readAll()
  const i = rows.findIndex((d) => d.id === demo.id)
  if (i >= 0) rows[i] = demo
  else rows.unshift(demo)
  writeAll(rows)
}

export function deleteLocalDemo(id: string): void {
  writeAll(readAll().filter((d) => d.id !== id))
}

export function copyLocalDemo(source: DemoWithSteps, title: string): DemoWithSteps {
  const now = new Date().toISOString()
  const copy: DemoWithSteps = {
    ...source,
    id: crypto.randomUUID(),
    title,
    status: 'draft',
    share_token: crypto.randomUUID(),
    tags: (source.tags ?? []).filter((t) => t !== SAMPLE_TAG && t !== 'demostacker-template'),
    created_at: now,
    updated_at: now,
    steps: source.steps.map((s) => ({ ...s, id: crypto.randomUUID() })),
  }
  upsertLocalDemo(copy)
  return copy
}

export function seedLocalSamples(demos: DemoWithSteps[]): void {
  for (const demo of demos) upsertLocalDemo(demo)
}
