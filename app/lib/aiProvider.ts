import { config, type BedrockConfig, type SelfHostedModelConfig } from './config'
import { getBedrockConfigAsync } from './bedrockSettings'
import { bedrockChatAsync, createBedrockClient, type UserContent } from './bedrockChat'
import { selfHostedChatAsync, toSelfHostedContent } from './selfHostedChat'

export type AiProvider =
  | { kind: 'selfHosted'; selfHosted: SelfHostedModelConfig }
  | { kind: 'bedrock'; bedrock: BedrockConfig }

export const NO_AI_PROVIDER = 'Er is geen AI ingesteld: zet aiProviders.selfHosted in config.json of een Bedrock-key in Instellingen.'
export const SELF_HOSTED_NOT_CONFIGURED = 'Je eigen model is niet ingesteld: zet aiProviders.selfHosted in config.json.'

// Your own model wins over Bedrock as soon as aiProviders.selfHosted is in config.json.
export async function getAiProviderAsync(): Promise<AiProvider | null> {
  const selfHosted = config.aiProviders?.selfHosted
  if (selfHosted) return { kind: 'selfHosted', selfHosted }
  const current = await getBedrockConfigAsync()
  return current ? { kind: 'bedrock', bedrock: current.bedrock } : null
}

// The model only picks the Bedrock model; your own model always uses the one in config.json.
export async function aiChatAsync(provider: AiProvider, bedrockModel: string, system: string, content: UserContent): Promise<string> {
  if (provider.kind === 'bedrock') {
    return bedrockChatAsync(createBedrockClient(provider.bedrock), bedrockModel, system, content)
  }
  const reply = await selfHostedChatAsync(provider.selfHosted, [
    { role: 'system', content: system },
    { role: 'user', content: toSelfHostedContent(content) },
  ])
  return reply.text
}

export function aiModelName(provider: AiProvider, bedrockModel: string): string {
  return provider.kind === 'selfHosted' ? provider.selfHosted.model : bedrockModel
}
