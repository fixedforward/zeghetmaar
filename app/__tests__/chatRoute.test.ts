// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { NextRequest } from 'next/server'

const { config, createMock, getBedrockMock } = vi.hoisted(() => ({
  config: { aiProviders: {} as { bedrock?: { apiKey: string; region: string } } },
  createMock: vi.fn(),
  getBedrockMock: vi.fn(),
}))

vi.mock('@/app/lib/config', () => ({ config }))
vi.mock('@/app/lib/store', () => ({ store: { settings: { getBedrockAsync: getBedrockMock } } }))
vi.mock('@anthropic-ai/bedrock-sdk', () => ({
  AnthropicBedrock: vi.fn(function () { return { messages: { create: createMock } } }),
}))

import { AnthropicBedrock } from '@anthropic-ai/bedrock-sdk'
import { POST } from '../api/chat/route'
import { DEFAULT_MODEL } from '../config/models'

function chatRequest(body: Record<string, unknown>): NextRequest {
  return new NextRequest('http://localhost/api/chat', { method: 'POST', body: JSON.stringify(body) })
}

beforeEach(() => {
  vi.clearAllMocks()
  config.aiProviders.bedrock = { apiKey: 'bedrock-key', region: 'eu-west-1' }
  getBedrockMock.mockResolvedValue(null)
  createMock.mockResolvedValue({ stop_reason: 'end_turn', content: [{ type: 'text', text: 'Dag!' }] })
})

describe('POST /api/chat', () => {
  it('answers through Bedrock with the configured key and region', async () => {
    const res = await POST(chatRequest({ prompt: 'Vertaal', text: 'Bye', model: 'eu.anthropic.claude-haiku-5-5' }))

    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ response: 'Dag!' })
    expect(AnthropicBedrock).toHaveBeenCalledWith({ apiKey: 'bedrock-key', awsRegion: 'eu-west-1' })
    expect(createMock).toHaveBeenCalledWith(expect.objectContaining({
      model: 'eu.anthropic.claude-haiku-5-5',
      system: 'Vertaal',
      messages: [{ role: 'user', content: 'Bye' }],
    }))
  })

  it('uses the key saved in Instellingen over the one in config.json', async () => {
    getBedrockMock.mockResolvedValue({ apiKey: 'saved-key', region: 'us-east-1' })

    await POST(chatRequest({ prompt: 'Vertaal' }))

    expect(AnthropicBedrock).toHaveBeenCalledWith({ apiKey: 'saved-key', awsRegion: 'us-east-1' })
  })

  it('uses the default model for an unknown or missing model', async () => {
    await POST(chatRequest({ prompt: 'Vertaal', model: 'minimax/minimax-m2.5:free' }))
    await POST(chatRequest({ prompt: 'Vertaal' }))

    expect(createMock).toHaveBeenNthCalledWith(1, expect.objectContaining({ model: DEFAULT_MODEL }))
    expect(createMock).toHaveBeenNthCalledWith(2, expect.objectContaining({ model: DEFAULT_MODEL }))
  })

  it('answers 400 without a prompt', async () => {
    const res = await POST(chatRequest({ text: 'Bye' }))

    expect(res.status).toBe(400)
    expect(createMock).not.toHaveBeenCalled()
  })

  it('answers 500 when Bedrock is not configured', async () => {
    config.aiProviders.bedrock = undefined

    const res = await POST(chatRequest({ prompt: 'Vertaal' }))

    expect(res.status).toBe(500)
    expect(createMock).not.toHaveBeenCalled()
  })

  it('answers 502 when the Bedrock call fails', async () => {
    createMock.mockRejectedValue(new Error('403 Forbidden'))

    const res = await POST(chatRequest({ prompt: 'Vertaal' }))

    expect(res.status).toBe(502)
  })
})
