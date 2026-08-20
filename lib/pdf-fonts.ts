// Lazy-loads and registers the font a localized jsPDF export needs.
// Latin-script locales use the built-in Helvetica; ja/ko fetch a subsetted
// Noto Sans from /public/fonts (see public/fonts/README.md). jsPDF subsets
// the embedded font to the glyphs actually used, so PDF size stays small.
import type { jsPDF } from 'jspdf'

interface PdfFontConfig {
  family: string
  files: { style: 'normal' | 'bold'; url: string; vfs: string }[]
}

const PDF_FONTS: Record<string, PdfFontConfig> = {
  ja: {
    family: 'NotoSansJP',
    files: [
      { style: 'normal', url: '/fonts/NotoSansJP-Regular.ttf', vfs: 'NotoSansJP-Regular.ttf' },
      { style: 'bold', url: '/fonts/NotoSansJP-Bold.ttf', vfs: 'NotoSansJP-Bold.ttf' },
    ],
  },
  ko: {
    family: 'NotoSansKR',
    files: [
      { style: 'normal', url: '/fonts/NotoSansKR-Regular.ttf', vfs: 'NotoSansKR-Regular.ttf' },
      { style: 'bold', url: '/fonts/NotoSansKR-Bold.ttf', vfs: 'NotoSansKR-Bold.ttf' },
    ],
  },
}

// Fetched font data survives across exports in the session.
const fontCache = new Map<string, string>()

async function fetchFontBase64(url: string): Promise<string> {
  const cached = fontCache.get(url)
  if (cached) return cached
  const res = await fetch(url)
  if (!res.ok) throw new Error(`Font fetch failed: ${url} (${res.status})`)
  const buf = new Uint8Array(await res.arrayBuffer())
  let bin = ''
  const CHUNK = 0x8000
  for (let i = 0; i < buf.length; i += CHUNK) {
    bin += String.fromCharCode.apply(null, Array.from(buf.subarray(i, i + CHUNK)))
  }
  const b64 = btoa(bin)
  fontCache.set(url, b64)
  return b64
}

/**
 * Registers the font family the given language needs on the document and
 * returns the family name to pass to doc.setFont(). Falls back to Helvetica
 * when the language ships no custom font or the download fails (CJK text
 * would then render blank, but the export still completes).
 */
export async function registerPdfFont(doc: jsPDF, language: string): Promise<string> {
  const config = PDF_FONTS[language.split('-')[0]]
  if (!config) return 'helvetica'
  try {
    for (const file of config.files) {
      doc.addFileToVFS(file.vfs, await fetchFontBase64(file.url))
      doc.addFont(file.vfs, config.family, file.style)
    }
    return config.family
  } catch (err) {
    console.error('PDF font load failed — falling back to Helvetica:', err)
    return 'helvetica'
  }
}
