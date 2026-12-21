// @vitest-environment node
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { NextRequest } from 'next/server'
import { useMemoryMongoStore } from './helpers/memoryMongo'
import { USER_A, addTestUserAsync, loginAs } from './helpers/testUsers'
import type { AppStore, UserStore } from '../lib/store/types'

const { authMock, store, storeForUser, config } = vi.hoisted(() => ({
  authMock: vi.fn(),
  store: {} as AppStore,
  storeForUser: vi.fn<(userId: string) => UserStore>(),
  config: { aiProviders: {} as { bedrock?: { apiKey: string; region: string } } },
}))

vi.mock('@/auth', () => ({ auth: authMock }))
vi.mock('@/app/lib/store', () => ({ store, storeForUser }))
vi.mock('@/app/lib/config', () => ({ config }))

import { GET, PUT, DELETE } from '../api/settings/bedrock/route'

function shortTermKey(region: string, signedAt: string): string {
  const url = `bedrock.amazonaws.com/?X-Amz-Credential=ASIAEXAMPLE%2F20261218%2F${region}%2Fbedrock%2Faws4_request&X-Amz-Date=${signedAt}&X-Amz-Expires=43200`
  return `bedrock-api-key-${Buffer.from(url).toString('base64')}`
}

const put = (body: unknown) =>
  PUT(new NextRequest('http://localhost/api/settings/bedrock', { method: 'PUT', body: JSON.stringify(body) }))

describe('/api/settings/bedrock', () => {
  useMemoryMongoStore(store, storeForUser)

  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-18T16:00:00Z'))
    await addTestUserAsync(store, 'me@example.com', { isAdmin: true })
    await addTestUserAsync(store, USER_A)
    loginAs(authMock, 'me@example.com')
    config.aiProviders.bedrock = undefined
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('requires login', async () => {
    loginAs(authMock, null)

    expect((await GET()).status).toBe(401)
    expect((await put({ apiKey: 'ABSKx', region: 'eu-west-1' })).status).toBe(401)
    expect((await DELETE()).status).toBe(401)
    expect(await store.settings.getBedrockAsync()).toBeNull()
  })

  it('answers 403 for a user who is not an admin and changes nothing', async () => {
    loginAs(authMock, USER_A)

    expect((await GET()).status).toBe(403)
    expect((await put({ apiKey: 'ABSKx', region: 'eu-west-1' })).status).toBe(403)
    expect((await DELETE()).status).toBe(403)
    expect(await store.settings.getBedrockAsync()).toBeNull()
  })

  it('GET says nothing is set, or that config.json holds the key', async () => {
    expect(await (await GET()).json()).toEqual({ source: null, region: null, expiresAt: null, hasConfigKey: false })

    config.aiProviders.bedrock = { apiKey: 'ABSKfromconfig', region: 'us-east-1' }
    expect(await (await GET()).json()).toEqual({ source: 'config', region: 'us-east-1', expiresAt: null, hasConfigKey: true })
  })

  it('saves a short-term key with the region and expiry from the key, and never returns the key', async () => {
    const apiKey = shortTermKey('eu-west-1', '20261218T154632Z')

    const res = await put({ apiKey, region: '' })

    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body).toEqual({ source: 'settings', region: 'eu-west-1', expiresAt: '2026-12-19T03:46:32.000Z', hasConfigKey: false })
    expect(JSON.stringify(body)).not.toContain('bedrock-api-key')
    expect(await store.settings.getBedrockAsync()).toEqual({ apiKey, region: 'eu-west-1' })
  })

  it('refuses a region that does not match the key, an unknown region and an expired key', async () => {
    expect((await put({ apiKey: shortTermKey('eu-west-1', '20261218T154632Z'), region: 'us-west-1' })).status).toBe(400)
    expect((await put({ apiKey: 'ABSKlongterm', region: 'Ireland' })).status).toBe(400)
    expect((await put({ apiKey: shortTermKey('eu-west-1', '20261217T010000Z') })).status).toBe(400)
    expect(await store.settings.getBedrockAsync()).toBeNull()
  })

  it('needs a region for a long-term key, and an API-key at all', async () => {
    expect((await put({ apiKey: 'ABSKlongterm' })).status).toBe(400)
    expect((await put({ region: 'eu-west-1' })).status).toBe(400)

    const res = await put({ apiKey: ' ABSKlongterm ', region: 'eu-west-1' })

    expect(await res.json()).toEqual({ source: 'settings', region: 'eu-west-1', expiresAt: null, hasConfigKey: false })
    expect(await store.settings.getBedrockAsync()).toEqual({ apiKey: 'ABSKlongterm', region: 'eu-west-1' })
  })

  it('the saved key wins over config.json, and DELETE falls back to it', async () => {
    config.aiProviders.bedrock = { apiKey: 'ABSKfromconfig', region: 'us-east-1' }
    await put({ apiKey: 'ABSKsaved', region: 'eu-west-1' })
    expect((await (await GET()).json()).source).toBe('settings')

    const res = await DELETE()

    expect(await res.json()).toEqual({ source: 'config', region: 'us-east-1', expiresAt: null, hasConfigKey: true })
    expect(await store.settings.getBedrockAsync()).toBeNull()
  })
})
