import { isCloudEdition } from '@/lib/edition'
import { registerPlugin } from '@/lib/plugins/registry'

/**
 * Attempt to load Cloud proprietary plugins.
 *
 * In Community Edition this is a no-op.
 * In Cloud Edition, install `@demostacker/cloud-ai` from the private
 * demostacker-cloud repo. When the package is absent we register a marker
 * so the UI can show upgrade CTAs.
 */
export async function registerCloudPlugins(): Promise<void> {
  if (!isCloudEdition()) return

  try {
    // webpackIgnore: optional private dependency — must not fail CE builds.
    const mod = await import(
      /* webpackIgnore: true */
      '@demostacker/cloud-ai'
    ).catch(() => null)
    if (mod && typeof (mod as { register?: unknown }).register === 'function') {
      ;(mod as { register: (r: typeof registerPlugin) => void }).register(registerPlugin)
      return
    }
  } catch {
    // fall through to marker
  }

  registerPlugin({
    id: 'aiAssist',
    label: 'AI Assist',
    available: false,
  })
}
