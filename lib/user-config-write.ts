/** Serialize user_configs read-merge-write so welcome flags and booth config
 *  cannot clobber each other when two saves overlap. */
let chain: Promise<unknown> = Promise.resolve()

export function withUserConfigLock<T>(fn: () => Promise<T>): Promise<T> {
  const run = chain.then(fn, fn)
  chain = run.then(() => undefined, () => undefined)
  return run
}
