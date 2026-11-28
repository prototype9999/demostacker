declare module '@demostacker/cloud-ai' {
  export type PluginId = 'aiAssist'
  export interface DemoStackerPlugin {
    id: PluginId
    label: string
    available: boolean
  }
  export function register(
    registerPlugin: (plugin: DemoStackerPlugin) => void,
  ): void
  export function runAssist(input: {
    prompt: string
    context?: Record<string, unknown>
  }): Promise<{ text: string }>
}
