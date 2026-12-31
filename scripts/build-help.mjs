// Compiles docs/help/*.md into lib/help/content.generated.json.
//
// Runs on predev/prebuild (alongside copy-pdf-worker.mjs), so `npm run build`
// doubles as the docs lint gate: the dialect below is strict and anything the
// parser does not recognise fails the build with a file:line message.
//
// Dialect (see CLAUDE.md "Help Center docs" for the authoring cheat-sheet):
//   ---  key: value frontmatter  ---   slug/title/section/order/summary/updated[/roles]
//   ## Heading                         h2 block (id slugified + deduped, drives the TOC)
//   prose paragraphs                   p block
//   - item                             list block (consecutive lines)
//   > [!NOTE] / > [!WARN]              note block (following `>` lines are the body)
//   :::steps ... :::                   steps container; inside it:
//     ### Step title {role=creator}    one step (role optional); following prose = body
//   ![Caption](/docs/slug/x.png)       media image (exists checked against public/)
//   !video[Caption](/docs/slug/x.mp4)  media video
//   !embed[Caption](https://...)       media embed (share links, hosted video)
//   Inline: **bold**, `code`, [text](url)
//
// Output is deterministic: stable sort, no timestamps — repeat builds are
// byte-identical so the static export stays reproducible.

import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')
const SRC_DIR = path.join(ROOT, 'docs', 'help')
const OUT_FILE = path.join(ROOT, 'lib', 'help', 'content.generated.json')

const ROLES = new Set(['creator', 'presenter', 'certifier', 'org-admin'])
// Former brand names that must never come back into the public docs. Lowercase
// "strategy" is an ordinary word and stays allowed.
const BANNED = /[Mm]icro[Ss]trategy|MICROSTRATEGY|\b(?:Strategy|STRATEGY|[Mm]osaic|MOSAIC)\b/
const REQUIRED_FRONTMATTER = ['slug', 'title', 'section', 'order', 'summary', 'updated']

let failed = false
function fail(file, line, msg) {
  console.error(`build-help: ${file}${line ? `:${line}` : ''}: ${msg}`)
  failed = true
}

// ---------------------------------------------------------------- inlines

// Tokenizes **bold**, `code` and [text](url) runs. No nesting (bold inside a
// link etc.) — the dialect keeps prose simple on purpose.
function parseInlines(text, file, line) {
  const out = []
  let rest = text
  const push = (k, t, href) => {
    if (t === '') return
    out.push(href !== undefined ? { k, text: t, href } : { k, text: t })
  }
  while (rest.length > 0) {
    const m = rest.match(/(\*\*(.+?)\*\*|`([^`]+)`|\[([^\]]+)\]\(([^)\s]+)\)|\*([^*\s][^*]*)\*)/)
    if (!m) {
      push('t', rest)
      break
    }
    push('t', rest.slice(0, m.index))
    if (m[2] !== undefined) push('b', m[2])
    else if (m[3] !== undefined) push('c', m[3])
    else if (m[6] !== undefined) push('i', m[6])
    else {
      if (!/^(https?:\/\/|\/|#|mailto:)/.test(m[5])) {
        fail(file, line, `link URL must be absolute, root-relative, #anchor or mailto: — got "${m[5]}"`)
      }
      push('a', m[4], m[5])
    }
    rest = rest.slice(m.index + m[1].length)
  }
  // Leftover marker characters usually mean a typo'd construct.
  const flat = out.map((i) => i.text).join('')
  if (/\*\*/.test(flat)) fail(file, line, 'unbalanced ** in inline text')
  return out
}

function slugifyHeading(text) {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-')
}

// ---------------------------------------------------------------- frontmatter

function parseFrontmatter(lines, file) {
  if (lines[0] !== '---') {
    fail(file, 1, 'file must start with a --- frontmatter fence')
    return { meta: {}, bodyStart: 0 }
  }
  const meta = {}
  let i = 1
  for (; i < lines.length; i++) {
    if (lines[i] === '---') return { meta, bodyStart: i + 1 }
    const m = lines[i].match(/^([a-z-]+):\s*(.*)$/)
    if (!m) {
      fail(file, i + 1, `frontmatter line is not "key: value": "${lines[i]}"`)
      continue
    }
    meta[m[1]] = m[2].trim()
  }
  fail(file, lines.length, 'frontmatter fence never closed')
  return { meta, bodyStart: i }
}

// ---------------------------------------------------------------- body

function parseBody(lines, bodyStart, file, headingIds) {
  const blocks = []
  let i = bodyStart

  const mediaBlock = (kind, caption, src, line) => {
    if (!/^\/docs\//.test(src) && !/^https:\/\//.test(src)) {
      fail(file, line, `media src must start with /docs/ or https:// — got "${src}"`)
    }
    const exists = src.startsWith('/docs/')
      ? fs.existsSync(path.join(ROOT, 'public', src))
      : true
    let poster
    if (kind === 'video' && src.startsWith('/docs/')) {
      for (const ext of ['-poster.jpg', '-poster.png']) {
        const candidate = src.replace(/\.(mp4|webm)$/i, ext)
        if (candidate !== src && fs.existsSync(path.join(ROOT, 'public', candidate))) {
          poster = candidate
          break
        }
      }
    }
    return poster ? { type: 'media', kind, src, caption, exists, poster } : { type: 'media', kind, src, caption, exists }
  }

  while (i < lines.length) {
    const line = lines[i]
    const n = i + 1 // 1-based for messages

    if (line.trim() === '') {
      i++
      continue
    }

    // ## Heading
    let m = line.match(/^## (.+)$/)
    if (m) {
      let id = slugifyHeading(m[1])
      let dedup = 2
      while (headingIds.has(id)) id = `${slugifyHeading(m[1])}-${dedup++}`
      headingIds.add(id)
      blocks.push({ type: 'h2', text: m[1].trim(), id })
      i++
      continue
    }
    if (/^#(#{2,})? /.test(line)) {
      fail(file, n, 'only ## headings are allowed at article level (### is reserved for steps inside :::steps)')
      i++
      continue
    }

    // Media: image / video / embed
    m = line.match(/^!\[([^\]]*)\]\(([^)\s]+)\)\s*$/)
    if (m) {
      blocks.push(mediaBlock('image', m[1].trim(), m[2], n))
      i++
      continue
    }
    m = line.match(/^!(video|embed)\[([^\]]*)\]\(([^)\s]+)\)\s*$/)
    if (m) {
      blocks.push(mediaBlock(m[1], m[2].trim(), m[3], n))
      i++
      continue
    }

    // > [!NOTE] / > [!WARN] callouts
    m = line.match(/^> \[!(NOTE|WARN)\]\s*$/)
    if (m) {
      const tone = m[1] === 'WARN' ? 'warn' : 'default'
      const bodyLines = []
      i++
      while (i < lines.length && /^>( |$)/.test(lines[i])) {
        bodyLines.push(lines[i].replace(/^> ?/, ''))
        i++
      }
      if (bodyLines.join(' ').trim() === '') fail(file, n, 'callout has no body')
      blocks.push({ type: 'note', tone, inlines: parseInlines(bodyLines.join(' ').trim(), file, n) })
      continue
    }
    if (/^>/.test(line)) {
      fail(file, n, 'blockquotes must start with "> [!NOTE]" or "> [!WARN]"')
      i++
      continue
    }

    // - list items (consecutive lines)
    if (/^- /.test(line)) {
      const items = []
      while (i < lines.length && /^- /.test(lines[i])) {
        items.push(parseInlines(lines[i].slice(2).trim(), file, i + 1))
        i++
      }
      blocks.push({ type: 'list', items })
      continue
    }

    // :::steps container
    if (line.trim() === ':::steps') {
      const steps = []
      let cur = null
      i++
      const startLine = n
      let closed = false
      for (; i < lines.length; i++) {
        const l = lines[i]
        if (l.trim() === ':::') {
          closed = true
          i++
          break
        }
        if (l.trim() === '') continue
        const sm = l.match(/^### (.+?)(?:\s*\{role=([a-z-]+)\})?\s*$/)
        if (sm) {
          cur = { title: sm[1].trim(), bodyText: [] }
          if (sm[2] !== undefined) {
            if (!ROLES.has(sm[2])) fail(file, i + 1, `unknown role "${sm[2]}" (allowed: ${[...ROLES].join(', ')})`)
            cur.role = sm[2]
          }
          steps.push(cur)
          continue
        }
        if (!cur) {
          fail(file, i + 1, 'content inside :::steps must follow a "### Step title" line')
          continue
        }
        cur.bodyText.push(l.trim())
      }
      if (!closed) fail(file, startLine, ':::steps container never closed with ":::"')
      if (steps.length === 0) fail(file, startLine, ':::steps container has no steps')
      blocks.push({
        type: 'steps',
        steps: steps.map((s) => {
          const step = { title: s.title, body: parseInlines(s.bodyText.join(' '), file, startLine) }
          if (s.role) step.role = s.role
          return step
        }),
      })
      continue
    }
    if (/^:::/.test(line)) {
      fail(file, n, `unknown ::: container "${line.trim()}" (only :::steps is supported)`)
      i++
      continue
    }

    // Plain paragraph: consume until a blank line or a structural line.
    const para = []
    while (
      i < lines.length &&
      lines[i].trim() !== '' &&
      !/^(## |#{1,6} |- |> |!\[|!(video|embed)\[|:::)/.test(lines[i])
    ) {
      para.push(lines[i].trim())
      i++
    }
    blocks.push({ type: 'p', inlines: parseInlines(para.join(' '), file, n) })
  }

  return blocks
}

// ---------------------------------------------------------------- search text

function inlinesToText(inlines) {
  return inlines.map((i) => i.text).join('')
}

function blocksToText(blocks) {
  const parts = []
  for (const b of blocks) {
    if (b.type === 'h2') parts.push(b.text)
    else if (b.type === 'p' || b.type === 'note') parts.push(inlinesToText(b.inlines))
    else if (b.type === 'list') parts.push(b.items.map(inlinesToText).join(' '))
    else if (b.type === 'steps') parts.push(b.steps.map((s) => `${s.title} ${inlinesToText(s.body)}`).join(' '))
    else if (b.type === 'media') parts.push(b.caption)
  }
  return parts.join(' ').replace(/\s+/g, ' ').trim()
}

// ---------------------------------------------------------------- main

function main() {
  const sectionsFile = path.join(SRC_DIR, 'sections.json')
  if (!fs.existsSync(sectionsFile)) {
    console.error(`build-help: missing ${path.relative(ROOT, sectionsFile)}`)
    process.exit(1)
  }
  const sections = JSON.parse(fs.readFileSync(sectionsFile, 'utf8'))
  if (!Array.isArray(sections) || sections.some((s) => typeof s !== 'string')) {
    console.error('build-help: sections.json must be a JSON array of section keys')
    process.exit(1)
  }

  const files = fs
    .readdirSync(SRC_DIR)
    .filter((f) => f.endsWith('.md') && !f.startsWith('_'))
    .sort()

  const articles = []
  const seenSlugs = new Set()

  for (const file of files) {
    const lines = fs.readFileSync(path.join(SRC_DIR, file), 'utf8').split(/\r?\n/)
    lines.forEach((l, i) => {
      const hit = l.match(BANNED)
      if (hit) fail(file, i + 1, `former brand name "${hit[0]}" is not allowed in the docs`)
    })
    const { meta, bodyStart } = parseFrontmatter(lines, file)

    for (const key of REQUIRED_FRONTMATTER) {
      if (!meta[key]) fail(file, 1, `missing frontmatter field "${key}"`)
    }
    if (meta.slug && seenSlugs.has(meta.slug)) fail(file, 1, `duplicate slug "${meta.slug}"`)
    seenSlugs.add(meta.slug)
    if (meta.section && !sections.includes(meta.section)) {
      fail(file, 1, `unknown section "${meta.section}" (see docs/help/sections.json)`)
    }
    if (meta.updated && !/^\d{4}-\d{2}-\d{2}$/.test(meta.updated)) {
      fail(file, 1, `"updated" must be YYYY-MM-DD — got "${meta.updated}"`)
    }
    if (meta.order && !/^\d+$/.test(meta.order)) fail(file, 1, `"order" must be an integer — got "${meta.order}"`)
    const roles = meta.roles
      ? meta.roles.split(',').map((r) => r.trim()).filter(Boolean)
      : []
    for (const r of roles) {
      if (!ROLES.has(r)) fail(file, 1, `unknown role "${r}" in frontmatter (allowed: ${[...ROLES].join(', ')})`)
    }

    const headingIds = new Set()
    const blocks = parseBody(lines, bodyStart, file, headingIds)
    if (blocks.length === 0) fail(file, bodyStart + 1, 'article has no body')

    articles.push({
      slug: meta.slug ?? file.replace(/\.md$/, ''),
      title: meta.title ?? '',
      sectionKey: meta.section ?? '',
      order: Number(meta.order ?? 0),
      summary: meta.summary ?? '',
      updated: meta.updated ?? '',
      roles,
      file,
      blocks,
      searchText: `${meta.title ?? ''} ${meta.summary ?? ''} ${blocksToText(blocks)}`.trim(),
    })
  }

  // Duplicate order within a section is only a warning — it still sorts stably.
  const byNiche = new Map()
  for (const a of articles) {
    const key = `${a.sectionKey}:${a.order}`
    if (byNiche.has(key)) {
      console.warn(`build-help: warning: ${a.file} and ${byNiche.get(key)} share order ${a.order} in section "${a.sectionKey}"`)
    } else byNiche.set(key, a.file)
  }

  if (failed) process.exit(1)

  articles.sort((a, b) => {
    const s = sections.indexOf(a.sectionKey) - sections.indexOf(b.sectionKey)
    if (s !== 0) return s
    if (a.order !== b.order) return a.order - b.order
    return a.slug < b.slug ? -1 : 1
  })

  fs.mkdirSync(path.dirname(OUT_FILE), { recursive: true })
  fs.writeFileSync(OUT_FILE, JSON.stringify({ sections, articles }, null, 1) + '\n')
  const missing = articles.flatMap((a) => a.blocks.filter((b) => b.type === 'media' && !b.exists).map((b) => b.src))
  console.log(
    `build-help: ${articles.length} articles → ${path.relative(ROOT, OUT_FILE)}` +
      (missing.length ? ` (${missing.length} media slot${missing.length === 1 ? '' : 's'} awaiting assets)` : '')
  )
}

main()
