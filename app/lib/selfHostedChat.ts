import type { SelfHostedModelConfig } from './config'
import type { UserContent } from './bedrockChat'

export type SelfHostedContentPart =
  | { type: 'text'; text: string }
  | { type: 'image_url'; image_url: { url: string } }

export interface SelfHostedMessage {
  role: 'system' | 'user' | 'assistant'
  content: string | SelfHostedContentPart[]
}

export interface SelfHostedReply {
  text: string
  reasoning?: string
}

// A local model that thinks first can take a while.
export const SELF_HOSTED_TIMEOUT_MS = 120_000

const THINK_BLOCK = /<think>([\s\S]*?)<\/think>/g

interface ChatCompletion {
  choices?: { message?: { content?: string | null; reasoning?: string; reasoning_content?: string } }[]
}

// Calls POST <baseUrl>/chat/completions, the OpenAI API that Ollama, vLLM, llama.cpp and LM Studio all offer.
export async function selfHostedChatAsync(model: SelfHostedModelConfig, messages: SelfHostedMessage[]): Promise<SelfHostedReply> {
  const endpoint = `${model.baseUrl.replace(/\/+$/, '')}/chat/completions`
  const headers: Record<string, string> = { 'Content-Type': 'application/json' }
  if (model.apiKey) headers.Authorization = `Bearer ${model.apiKey}`

  let res: Response
  try {
    res = await fetch(endpoint, {
      method: 'POST',
      headers,
      body: JSON.stringify({ model: model.model, messages, stream: false }),
      signal: AbortSignal.timeout(SELF_HOSTED_TIMEOUT_MS),
    })
  } catch (err) {
    if (err instanceof Error && err.name === 'TimeoutError') {
      throw new Error(`No answer from ${endpoint} within ${SELF_HOSTED_TIMEOUT_MS / 1000} s`)
    }
    throw new Error(`Could not reach ${endpoint}: ${networkReason(err)}`)
  }

  if (!res.ok) {
    const body = (await res.text().catch(() => '')).slice(0, 300)
    throw new Error(`HTTP ${res.status} from ${endpoint}: ${body}`)
  }

  const message = ((await res.json()) as ChatCompletion).choices?.[0]?.message
  const reply = splitThinking(message?.content ?? '', message?.reasoning ?? message?.reasoning_content)
  if (!reply.text) throw new Error(`Model ${model.model} returned no text.`)
  return reply
}

export function toSelfHostedContent(content: UserContent): string | SelfHostedContentPart[] {
  if (typeof content === 'string') return content
  return content.flatMap((block): SelfHostedContentPart[] => {
    if (block.type === 'text') return [{ type: 'text', text: block.text }]
    if (block.type === 'image' && block.source.type === 'base64') {
      return [{ type: 'image_url', image_url: { url: `data:${block.source.media_type};base64,${block.source.data}` } }]
    }
    return []
  })
}

function splitThinking(content: string, reasoningField?: string): SelfHostedReply {
  const thoughts = [...content.matchAll(THINK_BLOCK)].map(match => match[1].trim()).filter(Boolean)
  const reasoning = reasoningField?.trim() || thoughts.join('\n\n')
  const text = content.replace(THINK_BLOCK, '').trim()
  return reasoning ? { text, reasoning } : { text }
}

// Node's fetch only says "fetch failed"; the real reason (ECONNREFUSED, ENOTFOUND, ...) is in its cause.
function networkReason(err: unknown): string {
  const cause = err instanceof Error ? err.cause : undefined
  if (cause instanceof Error) return cause.message
  return err instanceof Error ? err.message : String(err)
}
