import { AnthropicBedrock } from '@anthropic-ai/bedrock-sdk'
import type { BedrockConfig } from './config'

export type BedrockClient = Pick<AnthropicBedrock, 'messages'>

// A plain text, or blocks such as an image followed by a text.
export type UserContent = Parameters<BedrockClient['messages']['create']>[0]['messages'][number]['content']

export function createBedrockClient(bedrock: BedrockConfig): BedrockClient {
  return new AnthropicBedrock({ apiKey: bedrock.apiKey, awsRegion: bedrock.region })
}

export async function bedrockChatAsync(
  client: BedrockClient,
  model: string,
  system: string,
  content: UserContent,
): Promise<string> {
  const message = await client.messages.create({
    model,
    max_tokens: 16000,
    system,
    messages: [{ role: 'user', content }],
  })

  if (message.stop_reason === 'refusal') {
    throw new Error(`Model ${model} refused the request (${message.stop_details?.category ?? 'no category'}).`)
  }

  const response = message.content
    .flatMap(block => (block.type === 'text' ? [block.text] : []))
    .join('')
  if (!response) throw new Error(`Model ${model} returned no text.`)
  return response
}
