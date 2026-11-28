/**
 * Open-core plugin registry.
 *
 * Community Edition ships with an empty registry. Cloud Edition registers
 * proprietary modules (e.g. AI assist) at boot via `registerCloudPlugins()`.
 */

export type PluginId = 'aiAssist'

export interface DemoStackerPlugin {
  id: PluginId
  /** Short label for admin / upgrade UI. */
  label: string
  /** True when the proprietary implementation is loaded. */
  available: boolean
}

const plugins = new Map<PluginId, DemoStackerPlugin>()

export function registerPlugin(plugin: DemoStackerPlugin): void {
  plugins.set(plugin.id, plugin)
}

export function getPlugin(id: PluginId): DemoStackerPlugin | undefined {
  return plugins.get(id)
}

export function listPlugins(): DemoStackerPlugin[] {
  return Array.from(plugins.values())
}

export function hasPlugin(id: PluginId): boolean {
  return !!plugins.get(id)?.available
}

/** CE stub — Cloud overlay replaces / extends this at runtime. */
export function registerCommunityPlugins(): void {
  // Intentionally empty: paid modules are not shipped in CE.
}
