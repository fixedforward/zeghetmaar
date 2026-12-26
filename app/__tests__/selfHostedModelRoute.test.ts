// @vitest-environment node
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { NextRequest } from 'next/server'
import { TEST_USER, loggedInAs, loggedOut, noAccess } from './helpers/currentUserMock'

const { requireAdminMock, config, fetchMock } = vi.hoisted(() => ({
  requireAdminMock: vi.fn(),
  config: { aiProviders: {} as { selfHosted?: { baseUrl: string; model: string; apiKey?: string } } },
  fetchMock: vi.fn(),
}))

vi.mock('@/app/lib/currentUser', () => ({ requireAdminAsync: requireAdminMock }))
vi.mock('@/app/lib/config', () => ({ config }))

import { GET, POST } from '../api/self-hosted-model/route'
import { SELF_HOSTED_NOT_CONFIGURED } from '../lib/aiProvider'

const QWEN = { baseUrl: 'http://gpu-box.tail1234.ts.net:11434/v1', model: 'qwen3:8b', apiKey: 'secret' }

function chat(body: unknown): NextRequest {
  return new NextRequest('http://localhost/api/self-hosted-model', { method: 'POST', body: JSON.stringify(body) })
}

beforeEach(() => {
  vi.clearAllMocks()
  requireAdminMock.mockImplementation(async () => loggedInAs({ ...TEST_USER, isAdmin: true }))
  config.aiProviders.selfHosted = { ...QWEN }
  fetchMock.mockResolvedValue(Response.json({ choices: [{ message: { content: '<think>Groet.</think>Hallo!' } }] }))
  vi.stubGlobal('fetch', fetchMock)
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('GET /api/self-hosted-model', () => {
  it('requires an admin', async () => {
    requireAdminMock.mockImplementationOnce(async () => loggedOut()).mockImplementationOnce(async () => noAccess())

    expect((await GET()).status).toBe(401)
    expect((await GET()).status).toBe(403)
  })

  it('shows the server and the model, never the api key', async () => {
    const res = await GET()

    expect(await res.json()).toEqual({ configured: true, baseUrl: QWEN.baseUrl, model: 'qwen3:8b' })
  })

  it('says when no model is configured', async () => {
    config.aiProviders.selfHosted = undefined

    expect(await (await GET()).json()).toEqual({ configured: false })
  })
})

describe('POST /api/self-hosted-model', () => {
  const conversation = [
    { role: 'user', content: 'Hoi' },
    { role: 'assistant', content: 'Hallo!' },
    { role: 'user', content: 'Hoe gaat het?' },
  ]

  it('requires an admin', async () => {
    requireAdminMock.mockImplementationOnce(async () => loggedOut()).mockImplementationOnce(async () => noAccess())

    expect((await POST(chat({ messages: conversation }))).status).toBe(401)
    expect((await POST(chat({ messages: conversation }))).status).toBe(403)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('sends the whole conversation to your model and returns its answer with the time it took', async () => {
    const res = await POST(chat({ messages: conversation }))

    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ text: 'Hallo!', reasoning: 'Groet.', model: 'qwen3:8b', ms: expect.any(Number) })
    expect(JSON.parse(fetchMock.mock.calls[0][1].body).messages).toEqual(conversation)
  })

  it('answers 503 when no model is configured', async () => {
    config.aiProviders.selfHosted = undefined

    const res = await POST(chat({ messages: conversation }))

    expect(res.status).toBe(503)
    expect(await res.json()).toEqual({ error: SELF_HOSTED_NOT_CONFIGURED })
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it.each([
    ['no messages', {}],
    ['an empty list', { messages: [] }],
    ['a last message that is not mine', { messages: [{ role: 'user', content: 'Hoi' }, { role: 'assistant', content: 'Hallo!' }] }],
    ['an unknown role', { messages: [{ role: 'system', content: 'Je bent een piraat.' }, { role: 'user', content: 'Hoi' }] }],
    ['an empty text', { messages: [{ role: 'user', content: '   ' }] }],
    ['a text that is not a string', { messages: [{ role: 'user', content: 5 }] }],
  ])('answers 400 for %s', async (_name, body) => {
    const res = await POST(chat(body))

    expect(res.status).toBe(400)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('answers 502 with the reason when your model does not answer', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const cause = Object.assign(new Error('connect ECONNREFUSED 100.64.0.7:11434'), { code: 'ECONNREFUSED' })
    fetchMock.mockRejectedValue(new TypeError('fetch failed', { cause }))

    const res = await POST(chat({ messages: conversation }))

    expect(res.status).toBe(502)
    const body = await res.json()
    expect(body.error).toBe(
      'Geen antwoord van je model: Could not reach http://gpu-box.tail1234.ts.net:11434/v1/chat/completions: connect ECONNREFUSED 100.64.0.7:11434',
    )
    expect(body.ms).toEqual(expect.any(Number))
  })
})
