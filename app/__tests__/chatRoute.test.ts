// @vitest-environment node
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { NextRequest } from 'next/server'
import { TEST_USER, loggedInAs, loggedOut, noAccess } from './helpers/currentUserMock'

const { config, createMock, getBedrockMock, requireUserMock, fetchMock } = vi.hoisted(() => ({
  config: { aiProviders: {} as { bedrock?: { apiKey: string; region: string }; selfHosted?: { baseUrl: string; model: string } } },
  fetchMock: vi.fn(),
  createMock: vi.fn(),
  getBedrockMock: vi.fn(),
  requireUserMock: vi.fn(),
}))

vi.mock('@/app/lib/currentUser', () => ({ requireUserAsync: requireUserMock }))
vi.mock('@/app/lib/config', () => ({ config }))
vi.mock('@/app/lib/store', () => ({ store: { settings: { getBedrockAsync: getBedrockMock } } }))
vi.mock('@anthropic-ai/bedrock-sdk', () => ({
  AnthropicBedrock: vi.fn(function () { return { messages: { create: createMock } } }),
}))

import { AnthropicBedrock } from '@anthropic-ai/bedrock-sdk'
import { POST } from '../api/chat/route'
import { DEFAULT_MODEL } from '../config/models'
import { AI_DAILY_LIMIT, AI_LIMIT_REACHED } from '../lib/aiUsage'

function chatRequest(body: Record<string, unknown>): NextRequest {
  return new NextRequest('http://localhost/api/chat', { method: 'POST', body: JSON.stringify(body) })
}

beforeEach(() => {
  vi.clearAllMocks()
  requireUserMock.mockImplementation(async () => loggedInAs())
  config.aiProviders.bedrock = { apiKey: 'bedrock-key', region: 'eu-west-1' }
  config.aiProviders.selfHosted = undefined
  getBedrockMock.mockResolvedValue(null)
  createMock.mockResolvedValue({ stop_reason: 'end_turn', content: [{ type: 'text', text: 'Dag!' }] })
  vi.stubGlobal('fetch', fetchMock)
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('POST /api/chat', () => {
  it('requires login', async () => {
    requireUserMock.mockImplementation(async () => loggedOut())

    const res = await POST(chatRequest({ prompt: 'Vertaal', text: 'Bye' }))

    expect(res.status).toBe(401)
    expect(createMock).not.toHaveBeenCalled()
  })

  it('answers 403 for a user without access', async () => {
    requireUserMock.mockImplementation(async () => noAccess())

    const res = await POST(chatRequest({ prompt: 'Vertaal', text: 'Bye' }))

    expect(res.status).toBe(403)
    expect(createMock).not.toHaveBeenCalled()
  })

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

  it('answers through your own model when aiProviders.selfHosted is set, and leaves Bedrock alone', async () => {
    config.aiProviders.selfHosted = { baseUrl: 'http://gpu-box.tail1234.ts.net:11434/v1', model: 'qwen3:8b' }
    fetchMock.mockResolvedValue(Response.json({ choices: [{ message: { content: '<think>Kort.</think>Dag!' } }] }))

    const res = await POST(chatRequest({ prompt: 'Vertaal', text: 'Bye', model: DEFAULT_MODEL }))

    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ response: 'Dag!' })
    expect(fetchMock.mock.calls[0][0]).toBe('http://gpu-box.tail1234.ts.net:11434/v1/chat/completions')
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({
      model: 'qwen3:8b',
      messages: [{ role: 'system', content: 'Vertaal' }, { role: 'user', content: 'Bye' }],
      stream: false,
    })
    expect(createMock).not.toHaveBeenCalled()
  })

  it('answers 502 when your own model cannot be reached', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    config.aiProviders.selfHosted = { baseUrl: 'http://gpu-box.tail1234.ts.net:11434/v1', model: 'qwen3:8b' }
    fetchMock.mockRejectedValue(new TypeError('fetch failed'))

    const res = await POST(chatRequest({ prompt: 'Vertaal', text: 'Bye' }))

    expect(res.status).toBe(502)
    expect(createMock).not.toHaveBeenCalled()
  })

  it('answers 500 when no AI is configured', async () => {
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

describe('POST /api/chat AI limit', () => {
  function countingStore() {
    let used = 0
    const tryUseAsync = vi.fn(async (_date: string, limit: number) => used < limit && ++used > 0)
    return { tryUseAsync, store: { aiUsage: { tryUseAsync } } }
  }

  it('lets 50 calls through a day and answers 429 on the 51st without calling Bedrock', async () => {
    const { tryUseAsync, store } = countingStore()
    requireUserMock.mockImplementation(async () => loggedInAs(TEST_USER, store))

    for (let call = 1; call <= AI_DAILY_LIMIT; call++) {
      expect((await POST(chatRequest({ prompt: 'Vertaal', text: 'Bye' }))).status, `call ${call}`).toBe(200)
    }
    createMock.mockClear()
    const res = await POST(chatRequest({ prompt: 'Vertaal', text: 'Bye' }))

    expect(res.status).toBe(429)
    expect(await res.json()).toEqual({ error: AI_LIMIT_REACHED })
    expect(createMock).not.toHaveBeenCalled()
    expect(tryUseAsync).toHaveBeenLastCalledWith(expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/), AI_DAILY_LIMIT)
  })

  it('never limits the admin and does not count the admin', async () => {
    const tryUseAsync = vi.fn().mockResolvedValue(false)
    requireUserMock.mockImplementation(async () => loggedInAs({ ...TEST_USER, isAdmin: true }, { aiUsage: { tryUseAsync } }))

    const res = await POST(chatRequest({ prompt: 'Vertaal', text: 'Bye' }))

    expect(res.status).toBe(200)
    expect(tryUseAsync).not.toHaveBeenCalled()
  })

  it('does not count a request that is refused before the AI call', async () => {
    const tryUseAsync = vi.fn().mockResolvedValue(true)
    requireUserMock.mockImplementation(async () => loggedInAs(TEST_USER, { aiUsage: { tryUseAsync } }))

    expect((await POST(chatRequest({ text: 'Bye' }))).status).toBe(400)

    expect(tryUseAsync).not.toHaveBeenCalled()
  })
})
