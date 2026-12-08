/** Return `candidate` only if it is an absolute URL on `origin`; otherwise `fallback`. */
export function sameOriginUrl(candidate: string | undefined, origin: string, fallback: string): string {
  if (!candidate) return fallback
  try {
    return new URL(candidate).origin === origin ? candidate : fallback
  } catch {
    return fallback
  }
}
