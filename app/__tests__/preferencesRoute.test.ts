// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { NextRequest } from 'next/server'
import { useMemoryMongoStore } from './helpers/memoryMongo'
import { USER_A, USER_B, addTestUserAsync, loginAs } from './helpers/testUsers'
import type { AppStore, UserStore } from '../lib/store/types'

const { authMock, store, storeForUser } = vi.hoisted(() => ({
  authMock: vi.fn(),
  store: {} as AppStore,
  storeForUser: vi.fn<(userId: string) => UserStore>(),
}))

vi.mock('@/auth', () => ({ auth: authMock }))
vi.mock('@/app/lib/store', () => ({ store, storeForUser }))

import { GET, PUT } from '../api/me/preferences/route'

const put = (body: unknown) =>
  PUT(new NextRequest('http://localhost/api/me/preferences', { method: 'PUT', body: JSON.stringify(body) }))

describe('/api/me/preferences', () => {
  useMemoryMongoStore(store, storeForUser)

  beforeEach(async () => {
    await addTestUserAsync(store, USER_A)
    await addTestUserAsync(store, USER_B)
    loginAs(authMock, USER_A)
  })

  it('requires login', async () => {
    loginAs(authMock, null)

    expect((await GET()).status).toBe(401)
    expect((await put({ theme: 'dark' })).status).toBe(401)
  })

  it('returns an empty object at first', async () => {
    const res = await GET()

    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ preferences: {} })
  })

  it('saves the valid keys, drops the rest and merges a second PUT', async () => {
    const first = await put({ theme: 'donker', bogus: 1 })
    expect(first.status).toBe(200)
    expect(await first.json()).toEqual({ preferences: { theme: 'donker' } })

    const second = await put({ videoSize: 'klein' })
    expect(await second.json()).toEqual({ preferences: { theme: 'donker', videoSize: 'klein' } })
    expect(await (await GET()).json()).toEqual({ preferences: { theme: 'donker', videoSize: 'klein' } })
  })

  it('keeps the preferences of one user from another', async () => {
    await put({ theme: 'donker' })
    loginAs(authMock, USER_B)

    expect(await (await GET()).json()).toEqual({ preferences: {} })
  })

  it('answers 400 for a body without a valid key', async () => {
    for (const body of [{}, { bogus: 1 }, { theme: 'paars' }, null, 'donker']) {
      const res = await put(body)

      expect(res.status).toBe(400)
      expect(await res.json()).toEqual({ error: 'Ongeldige voorkeuren.' })
    }
  })
})
