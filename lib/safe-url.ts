/**
 * Only http(s) URLs may reach an iframe, anchor or window.open from
 * user-entered link fields (blocks javascript:/data:/etc schemes).
 */
export function safeHttpUrl(raw: string | null | undefined): string | null {
  const s = (raw ?? '').trim()
  if (!s) return null
  try {
    const u = new URL(s)
    return u.protocol === 'http:' || u.protocol === 'https:' ? u.href : null
  } catch {
    return null
  }
}
