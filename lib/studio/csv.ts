// Tiny CSV builder + browser download for the Analytics exports. Same anchor
// mechanics as the MosaicCalculator lead export; headers stay untranslated
// technical tokens (CSVs are data files consumed by spreadsheets/CRMs).

/** Quote-escape a single cell; null/undefined become the empty string. */
export function csvCell(v: unknown): string {
  if (v === null || v === undefined) return ''
  const s = typeof v === 'string' ? v : String(v)
  return `"${s.replace(/"/g, '""')}"`
}

/** Build a CSV document (CRLF rows, all cells quoted). */
export function buildCsv(header: string[], rows: unknown[][]): string {
  const lines = [header.map(csvCell).join(',')]
  for (const row of rows) lines.push(row.map(csvCell).join(','))
  return lines.join('\r\n')
}

/** Trigger a client-side download. The BOM makes Excel detect UTF-8. */
export function downloadCsv(filename: string, header: string[], rows: unknown[][]): void {
  const blob = new Blob(['\uFEFF' + buildCsv(header, rows)], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
}

/** `demostacker_<slug>_<type>_<YYYY-MM-DD>.csv` */
export function csvFilename(title: string, type: string): string {
  const slug =
    title
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 40) || 'share'
  return `demostacker_${slug}_${type}_${new Date().toISOString().slice(0, 10)}.csv`
}
