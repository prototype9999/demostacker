// In-memory Supabase stand-in for the Help Center screenshots: just enough
// PostgREST (eq/neq/in/is/order, embedded child rows, inserts, updates) to
// render populated pages. All people and companies are fictional.

import http from 'node:http'
import { SCREENS } from './sample-app.mjs'

export const MOCK_PORT = 9999
const MEDIA = `http://127.0.0.1:${MOCK_PORT}/media`
export const USER_ID = '11111111-1111-4111-8111-111111111111'
export const USER_EMAIL = 'alex@acme.example'
const ORG_ID = '22222222-2222-4222-8222-222222222222'
const JORDAN = '33333333-3333-4333-8333-333333333333'
const SAM = '44444444-4444-4444-8444-444444444444'
const PRIYA = '55555555-5555-4555-8555-555555555555'

const uid = (p, n) => `${p.repeat(8)}-0000-4000-8000-${String(n).padStart(12, '0')}`
const NOW = Date.now()
const ago = (hours, minutes = 0) => new Date(NOW - hours * 3600e3 - minutes * 60e3).toISOString()
const img = (n) => `${MEDIA}/${n}.png`

export const IDS = {
  standard: uid('a', 1), video: uid('a', 2), sandbox: uid('a', 3), stories: uid('a', 4), onboarding: uid('a', 5),
  collection: uid('b', 1), stackVideos: uid('b', 2), stackDemos: uid('b', 3), booth: uid('b', 4),
  shareCollection: uid('c', 1), shareDemo: uid('c', 2), shareInvite: uid('c', 3),
}

// ---------------------------------------------------------------- fixtures

const ORG = {
  id: ORG_ID, name: 'Acme', join_code: 'ACME-2026', seat_limit: 10, plan: 'unlimited', created_at: ago(5000),
  features: { calculator: true, orgLibrary: true, aiAssist: true },
}
const PROFILE = {
  id: USER_ID, role: 'admin', is_superadmin: false, disabled: false, full_name: 'Alex Morgan', title: 'Sales Engineer',
  company_name: 'Acme', email: USER_EMAIL, avatar: null, show_booth_tab: true, notify_by_email: true, created_at: ago(4000),
  organization_id: ORG_ID, organizations: ORG,
}
const member = (id, full_name, email, role, h) => ({ id, full_name, email, role, title: null, avatar: null, created_at: ago(h), disabled: false })
const MEMBERS = [
  member(USER_ID, 'Alex Morgan', USER_EMAIL, 'admin', 4000),
  member(JORDAN, 'Jordan Reyes', 'jordan@acme.example', 'creator', 3600),
  member(PRIYA, 'Priya Nair', 'priya@acme.example', 'creator', 2900),
  member(SAM, 'Sam Okafor', 'sam@acme.example', 'viewer', 2100),
]

const step = (demo, i, screen, title, extra = {}) => ({
  id: uid('d', demo * 100 + i), demo_id: uid('a', demo), position: i, image_url: img(screen), image_width: 1440, image_height: 810,
  title, caption: null, hotspots: [], section_id: null, zoom: null, ai_meta: null, media_kind: 'still', clip: null, callouts: [], ...extra,
})
const hotspot = {
  id: 'h1', type: 'hotspot', x: 0.01, y: 0.155, w: 0.135, h: 0.06, spotlight: true,
  card: { title: 'Open your orders', body: 'Every order and its status, in one list.', showNext: true, placement: 'right' },
}
const clip = { src: `${MEDIA}/tour.webm`, in: 0, out: 12, speed: 1, muted: true, segments: [
  { id: 's1', start: 0, end: 4 }, { id: 's2', start: 4, end: 8, speed: 1.5 }, { id: 's3', start: 8.6, end: 12 }] }

const demo = (n, title, demo_type, status, h, extra = {}) => ({
  id: uid('a', n), user_id: USER_ID, title, description: null, demo_type, status, share_token: `demo-token-${n}`, sections: [], intro: null,
  outro: null, tour: null, tags: [], autoplay: false, style: null, assets: [], created_at: ago(h + 200), updated_at: ago(h), ...extra,
})

const item = (id, title, screen, extra = {}) => ({ id, title, url: img(screen), content_type: 'image', thumbnail_url: img(screen), source: 'library', ...extra })
const hub = (n, name, layout, extra = {}) => ({
  id: uid('b', n), user_id: USER_ID, organization_id: ORG_ID, name, layout, booth_enabled: false, status: 'live', archived_at: null,
  template: 'eval', content: { topics: [] }, brand: {}, page: {}, legacy_event_id: null, created_at: ago(900), updated_at: ago(n * 5), ...extra,
})
const TOPICS = [
  { id: 't1', name: 'Product Demos', videos: [
    item('i1', 'Acme Ops overview', 'overview', { meta: '6 steps' }), item('i2', 'Order tracking tour', 'orders'), item('i3', 'Live dashboard', 'dashboard')] },
  { id: 't2', name: 'Customer Stories', videos: [item('i4', 'Example Outfitters', 'story'), item('i5', 'Results after 90 days', 'report')] },
  { id: 't3', name: 'Getting Started', videos: [item('i6', 'Customer setup guide', 'customers')] },
]
// The first item is the hero image; the text cover crops badly there.
const DASHBOARD_FIRST = [{ ...TOPICS[0], videos: [...TOPICS[0].videos].reverse() }, TOPICS[1], TOPICS[2]]
const HUBS = [
  hub(1, 'Acme Ops for Example Outfitters', 'collection', { content: { topics: DASHBOARD_FIRST }, brand: { brand_name: 'Acme', palette: 'emerald' },
    page: { overrides: { 'hero.h1': { text: 'Every order in one place' } } } }),
  hub(2, 'Customer stories', 'stack', { content: { topics: [TOPICS[1], TOPICS[2]] } }),
  hub(3, 'Product demos', 'stack', { content: { topics: TOPICS } }),
  hub(4, 'Trade show booth', 'booth', { booth_enabled: true, template: 'event', content: { topics: [], buttons: [
    { id: 'b1', label: 'Product demos', target: 'hub', hub_id: uid('b', 3) },
    { id: 'b2', label: 'Customer stories', target: 'hub', hub_id: uid('b', 2) }] } }),
]

const asset = (n, name, kind, screen, tags, extra = {}) => ({
  id: uid('e', n), user_id: USER_ID, name, kind, url: kind === 'video' ? `${MEDIA}/tour.webm` : img(screen), mime: null, size_bytes: 2_400_000,
  width: 1440, height: 810, duration: kind === 'video' ? 12 : null, tags, description: null, thumb_url: img(screen), created_at: ago(n * 30), updated_at: ago(n * 30), ...extra,
})

const orgItem = (n, name, type, screen, folder, status = 'certified') => ({
  id: uid('f', n), organization_id: ORG_ID, folder_id: folder ? uid('9', folder) : null, asset_id: null, demo_id: null, status,
  snapshot: { type, name, url: img(screen), thumb_url: img(screen), tags: [], share_token: type === 'demo' ? 'demo-token-1' : undefined, duration: type === 'video' ? 12 : null },
  note: null, review_note: null, submitted_by: JORDAN, submitter_name: 'Jordan Reyes', submitter_title: 'Solutions Consultant',
  reviewed_by: USER_ID, reviewed_at: ago(n * 40), created_at: ago(n * 50), updated_at: ago(n * 40),
})
const folder = (n, name, description) => ({ id: uid('9', n), organization_id: ORG_ID, name, description, position: n, created_by: USER_ID, created_at: ago(2000), updated_at: ago(2000) })

const share = (n, title, target_kind, audience, h, extra = {}) => ({
  id: uid('c', n), user_id: USER_ID, demo_id: null, stack_snapshot: null, hub_id: null, hub_snapshot: null, target_kind, audience, title,
  share_token: `share-token-${n}`, slug: null, brand_profile_id: null, brand_snapshot: null, expires_at: null, require_email: false, gate_mode: 'none',
  allowed_email_domains: null, owner_email_domain: null, notify_on_first_open: true, status: 'active', created_at: ago(h), updated_at: ago(h), ...extra,
})
const snap = ({ name, layout, booth_enabled, template, content, brand, page }) => ({ name, layout, booth_enabled, template, content, brand, page })

// One visit: open → a few items with watch time → optional completion.
const EVENTS = []
function visit(shareN, session, hoursAgo, who, items, complete, first = 'open') {
  let t = NOW - hoursAgo * 3600e3
  const push = (event_type, extra = {}) => {
    EVENTS.push({ id: EVENTS.length + 1, share_id: uid('c', shareN), recipient_id: null, session_id: session, email: who?.email ?? null,
      viewer_name: who?.name ?? null, event_type, step_index: null, duration_ms: null, item_id: null, item_title: null, meta: null, created_at: new Date(t).toISOString(), ...extra })
  }
  push(first, { meta: { device: 'Desktop · Chrome', tz: 'America/New_York' } })
  for (const [id, title, secs, idx] of items) {
    t += 4000
    push(shareN === 1 ? 'item_open' : 'step_view', { item_id: shareN === 1 ? id : null, item_title: title, step_index: idx })
    t += secs * 1000
    push('item_progress', { item_id: shareN === 1 ? id : null, item_title: title, step_index: idx, duration_ms: secs * 1000, meta: { pct: 100 } })
  }
  if (complete) push('complete')
}
const casey = { name: 'Casey Lin', email: 'casey@outfitters.example' }
const morgan = { name: 'Robin Diaz', email: 'robin@outfitters.example' }
const all = [['i1', 'Acme Ops overview', 95, 0], ['i2', 'Order tracking tour', 70, 1], ['i4', 'Example Outfitters', 48, 3], ['i5', 'Results after 90 days', 35, 4]]
visit(1, 'v-casey', 3, casey, all, true, 'return')
visit(1, 'v-casey', 50, casey, all.slice(0, 2), false)
visit(1, 'v-robin', 27, morgan, all.slice(0, 3), false)
visit(1, 'v-anon1', 76, null, all.slice(0, 1), false)
visit(1, 'v-anon2', 122, null, all.slice(0, 2), true)
visit(2, 'd-1', 30, null, all, true)
visit(2, 'd-2', 100, null, all.slice(0, 2), false)
for (const [i, h] of [200, 215, 240, 262, 290].entries()) visit(1, `v-old${i}`, h, null, all.slice(0, 3), i % 2 === 0)

const notif = (n, type, h, payload, read) => ({ id: uid('7', n), user_id: USER_ID, organization_id: ORG_ID, type, actor_id: JORDAN, collab_share_id: null, payload, read_at: read ? ago(h - 1) : null, created_at: ago(h) })

export const DB = {
  profiles: [PROFILE],
  organizations: [ORG],
  demos: [
    demo(1, 'Acme Ops product tour', 'standard', 'published', 2, { tags: ['Overview'] }),
    demo(2, 'Order tracking walkthrough', 'video', 'published', 26, { assets: [{ id: 'src1', url: `${MEDIA}/tour.webm`, name: 'Tour recording', duration: 12, width: 1440, height: 810 }] }),
    demo(3, 'Personalized dashboard', 'sandbox', 'draft', 49),
    demo(4, 'Customer results', 'standard', 'published', 75),
    demo(5, 'New customer onboarding', 'standard', 'draft', 120),
  ],
  demo_steps: [
    step(1, 0, 'dashboard', 'Start on the dashboard', { hotspots: [hotspot] }), step(1, 1, 'orders', 'Track every order'),
    step(1, 2, 'customers', 'Know your customers'), step(1, 3, 'report', 'Share the results'),
    step(2, 0, 'dashboard', 'Track an order', { media_kind: 'clip', clip, hotspots: [
      { id: 'c1', type: 'tooltip', x: 0.17, y: 0.11, w: 0.25, h: 0.18, at: 0, duration: 3, card: { title: 'Orders today', body: 'Updated every minute.', showNext: true, placement: 'bottom' } }] }),
    step(2, 1, 'orders', 'Order list'), step(4, 0, 'report', 'Results'), step(5, 0, 'customers', 'Add a customer'), step(3, 0, 'customers', 'Dashboard'),
  ],
  sandbox_screens: [
    { id: uid('8', 1), demo_id: IDS.sandbox, label: 'Dashboard', html_url: `${MEDIA}/dashboard.html`, position: 0, base_url: null, edits: {}, captured_at: ago(50), created_at: ago(50) },
    { id: uid('8', 2), demo_id: IDS.sandbox, label: 'Orders', html_url: `${MEDIA}/orders.html`, position: 1, base_url: null, edits: {}, captured_at: ago(50), created_at: ago(50) },
  ],
  sandbox_linkmaps: [{ demo_id: IDS.sandbox, map: { [uid('8', 1)]: { 'aside > span:nth-of-type(2)': { type: 'navigate', target: uid('8', 2) } } } }],
  hubs: HUBS,
  library_assets: [asset(1, 'Order tracking clip', 'video', 'orders', ['Product']), asset(2, 'Dashboard screenshot', 'image', 'dashboard', ['Product']),
    asset(3, 'Example Outfitters story', 'image', 'story', ['Customer story']), asset(4, 'Overview cover', 'image', 'overview', ['Brand'])],
  org_folders: [folder(1, 'Customer stories', 'Approved proof points'), folder(2, 'Product demos', 'Current product tours')],
  org_library_items: [orgItem(1, 'Acme Ops product tour', 'demo', 'overview', 2), orgItem(2, 'Example Outfitters story', 'image', 'story', 1),
    orgItem(3, 'Results after 90 days', 'image', 'report', 1), orgItem(4, 'Order tracking clip', 'video', 'orders', 2)],
  shares: [
    share(1, 'Acme Ops for Example Outfitters', 'hub', 'public', 320, { hub_id: IDS.collection, hub_snapshot: snap(HUBS[0]), gate_mode: 'name_email', require_email: true }),
    share(2, 'Acme Ops product tour', 'demo', 'public', 160, { demo_id: IDS.standard, slug: 'acme-ops-tour' }),
    share(3, 'Customer results', 'demo', 'invite', 140, { demo_id: IDS.stories }),
  ],
  share_recipients: [{ id: uid('6', 1), share_id: IDS.shareInvite, email: 'jamie@samplefoods.example', name: 'Jamie Fox', company: 'Sample Foods', invited_at: ago(140), first_opened_at: null, last_opened_at: null }],
  share_events: EVENTS,
  share_replay_batches: [],
  collab_shares: [],
  teams: [{ id: uid('5', 1), organization_id: ORG_ID, created_by: USER_ID, name: 'Sales East', created_at: ago(1500), updated_at: ago(1500) }],
  team_members: [{ team_id: uid('5', 1), user_id: JORDAN }, { team_id: uid('5', 1), user_id: SAM }],
  notifications: [
    notif(1, 'share_first_open', 3, { share_id: IDS.shareCollection, viewer_key: 'v-casey', viewer_name: 'Casey Lin', viewer_email: casey.email, title: 'Acme Ops for Example Outfitters' }),
    notif(2, 'collab_share', 20, { actor_name: 'Jordan Reyes', title: 'New customer onboarding', target_kind: 'demo' }),
  ],
}

const RPC = {
  list_org_members: () => MEMBERS,
  search_org_members: () => MEMBERS.slice(1),
  org_library_stats: () => DB.org_library_items.map((i, n) => ({ item_id: i.id, rating_avg: 4.8 - n * 0.2, rating_count: 12 - n * 2, rating_avg_q: 4.8 - n * 0.2, rating_count_q: 8, my_rating: null, hub_count: 6 - n, completion_pct: 72, completion_pct_q: 72 })),
  org_usage_stats: () => MEMBERS.slice(0, 3).map((m, n) => ({ user_id: m.id, sessions: 24 - n * 7, total_duration_ms: (24 - n * 7) * 140000, engagement_pct: 78 - n * 9 })),
  mark_notifications_read: () => 0,
  my_entitlements: () => null,
  my_join_request: () => null,
}

// ---------------------------------------------------------------- PostgREST-ish

const CHILDREN = { demos: ['demo_steps', 'demo_id'], teams: ['team_members', 'team_id'] }

function select(table, params) {
  let rows = DB[table] ?? []
  for (const [key, raw] of params) {
    if (['select', 'order', 'limit', 'offset', 'or', 'columns', 'on_conflict'].includes(key) || key.includes('->')) continue
    const m = raw.match(/^(eq|neq|in|is)\.(.*)$/)
    if (!m) continue
    const [, op, v] = m
    const list = op === 'in' ? v.slice(1, -1).split(',').map((s) => s.replace(/^"|"$/g, '')) : null
    rows = rows.filter((r) => {
      const cell = String(r[key] ?? null)
      return op === 'eq' ? cell === v : op === 'neq' ? cell !== v : op === 'in' ? list.includes(cell) : cell === v
    })
  }
  for (const [key, raw] of params) {
    if (key.includes('->') || key !== 'type') continue
    rows = rows.filter((r) => `eq.${r.type}` === raw)
  }
  const order = params.get('order')?.split(',')[0].split('.')
  if (order) rows = [...rows].sort((a, b) => (a[order[0]] > b[order[0]] ? 1 : a[order[0]] < b[order[0]] ? -1 : 0) * (order[1] === 'desc' ? -1 : 1))
  const child = CHILDREN[table]
  if (child && params.get('select')?.includes(child[0])) rows = rows.map((r) => ({ ...r, [child[0]]: DB[child[0]].filter((c) => c[child[1]] === r.id) }))
  return rows
}

/** `media`: Map of filename → { type, body } served under /media/. */
export function startMockBackend(media) {
  const server = http.createServer((req, res) => {
    const url = new URL(req.url, `http://127.0.0.1:${MOCK_PORT}`)
    const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*', 'access-control-expose-headers': '*' }
    const send = (code, body, headers = {}) => {
      res.writeHead(code, { 'content-type': 'application/json', ...cors, ...headers })
      res.end(req.method === 'HEAD' ? undefined : JSON.stringify(body))
    }
    if (req.method === 'OPTIONS') return send(200, {})

    if (url.pathname.startsWith('/media/')) {
      const name = url.pathname.slice(7)
      const html = name.endsWith('.html') && SCREENS[name.slice(0, -5)]
      const file = html ? { type: 'text/html', body: Buffer.from(html) } : media.get(name)
      if (!file) return send(404, {})
      const range = /bytes=(\d+)-(\d*)/.exec(req.headers.range ?? '')
      if (range) {
        const start = Number(range[1])
        const end = range[2] ? Number(range[2]) : file.body.length - 1
        res.writeHead(206, { ...cors, 'content-type': file.type, 'accept-ranges': 'bytes', 'content-range': `bytes ${start}-${end}/${file.body.length}`, 'content-length': end - start + 1 })
        return res.end(file.body.subarray(start, end + 1))
      }
      res.writeHead(200, { ...cors, 'content-type': file.type, 'accept-ranges': 'bytes', 'content-length': file.body.length })
      return res.end(file.body)
    }

    let raw = ''
    req.on('data', (c) => (raw += c))
    req.on('end', () => {
      const single = (req.headers.accept ?? '').includes('pgrst.object')
      if (url.pathname === '/auth/v1/user') {
        return send(200, { id: USER_ID, email: USER_EMAIL, aud: 'authenticated', role: 'authenticated', email_confirmed_at: ago(4000), created_at: ago(4000), user_metadata: { full_name: PROFILE.full_name } })
      }
      const rpc = url.pathname.match(/^\/rest\/v1\/rpc\/(.+)$/)
      if (rpc) return send(200, RPC[rpc[1]]?.() ?? [])
      const table = url.pathname.match(/^\/rest\/v1\/(\w+)$/)?.[1]
      if (!table) return send(200, {})
      let rows
      if (req.method === 'POST') {
        const body = JSON.parse(raw || '[]')
        rows = (Array.isArray(body) ? body : [body]).map((r, i) => ({ id: uid('0', NOW % 1e9 + i), created_at: ago(0), updated_at: ago(0), ...r }))
      } else rows = select(table, url.searchParams)
      if (single) return rows.length ? send(200, rows[0]) : send(406, { code: 'PGRST116', message: 'no rows' })
      const unread = table === 'notifications' ? rows.filter((r) => !r.read_at).length : rows.length
      return send(200, rows, { 'content-range': `0-${Math.max(rows.length - 1, 0)}/${unread}` })
    })
  })
  return new Promise((resolve) => server.listen(MOCK_PORT, '127.0.0.1', () => resolve(server)))
}
