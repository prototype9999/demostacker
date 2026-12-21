// A viewer's answer to "may the sender replay this visit?" on a share link. Session
// replay, and the ID that recognises a returning browser, run only after "yes".

export type ReplayConsent = 'yes' | 'no' | null

const consentKey = (shareId: string) => `demostacker_replay_consent_${shareId}`
export const shareSessionKey = (shareId: string) => `demostacker_share_session_${shareId}`

export function readReplayConsent(shareId: string): ReplayConsent {
  try {
    const v = localStorage.getItem(consentKey(shareId))
    return v === 'yes' || v === 'no' ? v : null
  } catch {
    return null
  }
}

export function saveReplayConsent(shareId: string, value: 'yes' | 'no'): void {
  try {
    localStorage.setItem(consentKey(shareId), value)
    if (value === 'no') localStorage.removeItem(shareSessionKey(shareId))
  } catch {}
}
