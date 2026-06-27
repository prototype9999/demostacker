import type { SupabaseClient } from '@supabase/supabase-js'
import type { LiveCapture, LiveLogEntry } from './types'

// Read access for Live Capture demos. The row is created by the extension; the
// entry HTML + network log live in the public `media` bucket (gzipped) and are
// fetched + inflated here, mirroring loadScreenHtml in replica-service.ts.

export async function getLiveCapture(client: SupabaseClient, demoId: string): Promise<LiveCapture | null> {
  // maybeSingle (not single) so a missing row returns null instead of a 406.
  const { data, error } = await client.from('live_captures').select('*').eq('demo_id', demoId).maybeSingle()
  if (error || !data) return null
  const row = data as Record<string, unknown>
  return {
    demo_id: demoId,
    entry_url: (row.entry_url as string) ?? null,
    log_url: (row.log_url as string) ?? null,
    base_url: (row.base_url as string) ?? null,
    captured_at: (row.captured_at as string) ?? '',
  }
}

async function fetchMaybeGzip(url: string): Promise<string> {
  try {
    const res = await fetch(url)
    if (!res.ok) return ''
    if (url.endsWith('.gz') && res.body) {
      const stream = res.body.pipeThrough(new DecompressionStream('gzip'))
      return await new Response(stream).text()
    }
    return await res.text()
  } catch {
    return ''
  }
}

export async function loadLiveAssets(cap: LiveCapture): Promise<{ entryHtml: string; log: LiveLogEntry[] }> {
  const [entryHtml, logStr] = await Promise.all([
    cap.entry_url ? fetchMaybeGzip(cap.entry_url) : Promise.resolve(''),
    cap.log_url ? fetchMaybeGzip(cap.log_url) : Promise.resolve(''),
  ])
  let log: LiveLogEntry[] = []
  try {
    log = logStr ? (JSON.parse(logStr) as LiveLogEntry[]) : []
  } catch {
    log = []
  }
  return { entryHtml, log }
}
