// A viewer's answer to "may the sender replay this visit?" on a share link. Session
// replay, and the ID that recognises a returning browser, run only after "yes".

export type ReplayConsent = 'yes' | 'no' | null

const consentKey = (shareId: string) => `demostacker_replay_consent_${shareId}`
export const shareSessionKey = (shareId: string) => `demostacker_share_session_${shareId}`
/** Local-only flag so a share pings first-open once per browser without storing a
 *  returning-visitor ID. Never sent to the server. */
export const shareFirstOpenKey = (shareId: string) => `demostacker_share_first_open_${shareId}`

export function hasNotifiedFirstOpen(shareId: string): boolean {
  try {
    return localStorage.getItem(shareFirstOpenKey(shareId)) === '1'
  } catch {
    return false
  }
}

export function markFirstOpenNotified(shareId: string): void {
  try {
    localStorage.setItem(shareFirstOpenKey(shareId), '1')
  } catch {}
}

/** Drop a stored visitor ID unless the viewer explicitly allowed replay. A leftover
 *  ID from before consent existed also means this browser already opened the share,
 *  so record that locally to keep first-open alerts from firing again. */
export function dropShareSessionUnlessAllowed(shareId: string, consent: ReplayConsent): void {
  try {
    if (consent === 'yes') return
    const hadSession = !!localStorage.getItem(shareSessionKey(shareId))
    localStorage.removeItem(shareSessionKey(shareId))
    if (hadSession) markFirstOpenNotified(shareId)
  } catch {}
}

export function readReplayConsent(shareId: string): ReplayConsent {
  try {
    const v = localStorage.getItem(consentKey(shareId))
    const consent: ReplayConsent = v === 'yes' || v === 'no' ? v : null
    dropShareSessionUnlessAllowed(shareId, consent)
    return consent
  } catch {
    return null
  }
}

export function saveReplayConsent(shareId: string, value: 'yes' | 'no'): void {
  try {
    localStorage.setItem(consentKey(shareId), value)
    dropShareSessionUnlessAllowed(shareId, value)
  } catch {}
}
