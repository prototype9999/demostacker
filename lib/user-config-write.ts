/** Serialize user_configs read-merge-write so welcome flags and booth config
 *  cannot clobber each other. The browser lock covers other tabs; the in-memory
 *  chain covers environments without the Locks API. */
const LOCK_NAME = 'demostacker-user-config'

let chain: Promise<unknown> = Promise.resolve()

function withMemoryLock<T>(fn: () => Promise<T>): Promise<T> {
  const run = chain.then(fn, fn)
  chain = run.then(() => undefined, () => undefined)
  return run
}

export function withUserConfigLock<T>(fn: () => Promise<T>): Promise<T> {
  const locks = typeof navigator !== 'undefined' ? navigator.locks : undefined
  if (locks?.request) return locks.request(LOCK_NAME, () => fn()) as Promise<T>
  return withMemoryLock(fn)
}
