// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from 'vitest'

const { config, getBedrockMock, bedrockChatMock, selfHostedChatMock } = vi.hoisted(() => ({
  config: { aiProviders: {} as { selfHosted?: { baseUrl: string; model: string } } },
  getBedrockMock: vi.fn(),
  bedrockChatMock: vi.fn(),
  selfHostedChatMock: vi.fn(),
}))

vi.mock('@/app/lib/config', () => ({ config }))
vi.mock('@/app/lib/bedrockSettings', () => ({ getBedrockConfigAsync: getBedrockMock }))
vi.mock('@/app/lib/bedrockChat', () => ({ bedrockChatAsync: bedrockChatMock, createBedrockClient: () => ({ client: 'bedrock' }) }))
vi.mock('@/app/lib/selfHostedChat', async importOriginal => ({
  ...(await importOriginal<typeof import('../lib/selfHostedChat')>()),
  selfHostedChatAsync: selfHostedChatMock,
}))

import { aiChatAsync, getAiProviderAsync } from '../lib/aiProvider'

const QWEN = { baseUrl: 'http://gpu-box.tail1234.ts.net:11434/v1', model: 'qwen3:8b' }
const BEDROCK = { apiKey: 'bedrock-key', region: 'eu-west-1' }

beforeEach(() => {
  vi.clearAllMocks()
  config.aiProviders.selfHosted = undefined
  getBedrockMock.mockResolvedValue({ bedrock: BEDROCK, source: 'config' })
  selfHostedChatMock.mockResolvedValue({ text: 'Dag!', reasoning: 'Kort.' })
  bedrockChatMock.mockResolvedValue('Dag!')
})

describe('getAiProviderAsync', () => {
  it('uses your own model when aiProviders.selfHosted is set, even with a Bedrock key', async () => {
    config.aiProviders.selfHosted = QWEN

    expect(await getAiProviderAsync()).toEqual({ kind: 'selfHosted', selfHosted: QWEN })
    expect(getBedrockMock).not.toHaveBeenCalled()
  })

  it('falls back to Bedrock without a self-hosted model', async () => {
    expect(await getAiProviderAsync()).toEqual({ kind: 'bedrock', bedrock: BEDROCK })
  })

  it('answers null when neither is set', async () => {
    getBedrockMock.mockResolvedValue(null)

    expect(await getAiProviderAsync()).toBeNull()
  })
})

describe('aiChatAsync', () => {
  it('sends the prompt as the system message to your own model and returns only the answer', async () => {
    const response = await aiChatAsync({ kind: 'selfHosted', selfHosted: QWEN }, 'eu.anthropic.claude-haiku-5-5', 'Vertaal', 'Bye')

    expect(response).toBe('Dag!')
    expect(selfHostedChatMock).toHaveBeenCalledWith(QWEN, [
      { role: 'system', content: 'Vertaal' },
      { role: 'user', content: 'Bye' },
    ])
    expect(bedrockChatMock).not.toHaveBeenCalled()
  })

  it('sends a picture to your own model as an image_url', async () => {
    await aiChatAsync({ kind: 'selfHosted', selfHosted: QWEN }, 'eu.anthropic.claude-haiku-5-5', 'Beschrijf', [
      { type: 'image', source: { type: 'base64', media_type: 'image/png', data: 'cG5n' } },
      { type: 'text', text: 'Wat zie je?' },
    ])

    expect(selfHostedChatMock.mock.calls[0][1][1]).toEqual({
      role: 'user',
      content: [{ type: 'image_url', image_url: { url: 'data:image/png;base64,cG5n' } }, { type: 'text', text: 'Wat zie je?' }],
    })
  })

  it('sends the request to Bedrock with the chosen model', async () => {
    const response = await aiChatAsync({ kind: 'bedrock', bedrock: BEDROCK }, 'eu.anthropic.claude-haiku-5-5', 'Vertaal', 'Bye')

    expect(response).toBe('Dag!')
    expect(bedrockChatMock).toHaveBeenCalledWith({ client: 'bedrock' }, 'eu.anthropic.claude-haiku-5-5', 'Vertaal', 'Bye')
    expect(selfHostedChatMock).not.toHaveBeenCalled()
  })
})
