import { config, type BedrockConfig } from './config'
import { store } from './store'

export type BedrockSource = 'settings' | 'config'

// The key saved in Instellingen wins over the one in config.json.
export async function getBedrockConfigAsync(): Promise<{ bedrock: BedrockConfig; source: BedrockSource } | null> {
  const saved = await store.settings.getBedrockAsync()
  if (saved) return { bedrock: saved, source: 'settings' }
  const fromConfig = config.aiProviders?.bedrock
  return fromConfig ? { bedrock: fromConfig, source: 'config' } : null
}
