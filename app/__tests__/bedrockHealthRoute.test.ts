// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { TEST_USER, loggedInAs, loggedOut, noAccess } from './helpers/currentUserMock'

const { requireAdminMock, getBedrockMock, createMock, config } = vi.hoisted(() => ({
  requireAdminMock: vi.fn(),
  getBedrockMock: vi.fn(),
  createMock: vi.fn(),
  config: { aiProviders: {} as { bedrock?: { apiKey: string; region: string } } },
}))

vi.mock('@/auth', () => ({ auth: async () => ({ user: { email: 'me@example.com' } }) }))
vi.mock('@/app/lib/currentUser', () => ({ requireAdminAsync: requireAdminMock }))
vi.mock('@/app/lib/store', () => ({ store: { settings: { getBedrockAsync: getBedrockMock } } }))
vi.mock('@/app/lib/config', () => ({ config }))
vi.mock('@anthropic-ai/bedrock-sdk', () => ({
  AnthropicBedrock: vi.fn(function () { return { messages: { create: createMock } } }),
}))

import { AnthropicBedrock } from '@anthropic-ai/bedrock-sdk'
import { GET } from '../api/health/bedrock/route'

beforeEach(() => {
  vi.clearAllMocks()
  requireAdminMock.mockImplementation(async () => loggedInAs({ ...TEST_USER, isAdmin: true }))
  getBedrockMock.mockResolvedValue({ apiKey: 'ABSKsaved', region: 'eu-west-1' })
  config.aiProviders.bedrock = undefined
  createMock.mockResolvedValue({ stop_reason: 'end_turn', content: [{ type: 'text', text: 'pong' }] })
})

describe('GET /api/health/bedrock', () => {
  it('requires login', async () => {
    requireAdminMock.mockImplementation(async () => loggedOut())

    expect((await GET()).status).toBe(401)
    expect(createMock).not.toHaveBeenCalled()
  })

  it('answers 403 for a user who is not an admin', async () => {
    requireAdminMock.mockImplementation(async () => noAccess())

    expect((await GET()).status).toBe(403)
    expect(createMock).not.toHaveBeenCalled()
  })

  it('sends one request with the saved key and says how long it took', async () => {
    const res = await GET()

    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ ok: true, ms: expect.any(Number) })
    expect(AnthropicBedrock).toHaveBeenCalledWith({ apiKey: 'ABSKsaved', awsRegion: 'eu-west-1' })
    expect(createMock).toHaveBeenCalledOnce()
  })

  it('answers 503 when no key is set anywhere', async () => {
    getBedrockMock.mockResolvedValue(null)

    const res = await GET()

    expect(res.status).toBe(503)
    expect(await res.json()).toEqual({ ok: false, error: 'Bedrock is niet ingesteld.' })
  })

  it('answers 503 with the Bedrock error when the request fails', async () => {
    createMock.mockRejectedValue(new Error('403 Authentication failed'))

    const res = await GET()

    expect(res.status).toBe(503)
    expect((await res.json()).error).toBe('Geen verbinding met Bedrock: 403 Authentication failed')
  })
})
