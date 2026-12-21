// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { useMemoryMongoStore } from './helpers/memoryMongo'
import { USER_A, addTestUserAsync, loginAs } from './helpers/testUsers'
import type { AppStore, UserStore } from '../lib/store/types'

const { authMock, store, storeForUser } = vi.hoisted(() => ({
  authMock: vi.fn(),
  store: {} as AppStore,
  storeForUser: vi.fn<(userId: string) => UserStore>(),
}))

vi.mock('@/auth', () => ({ auth: authMock }))
vi.mock('@/app/lib/store', () => ({ store, storeForUser }))

import { GET } from '../api/me/route'

describe('GET /api/me', () => {
  useMemoryMongoStore(store, storeForUser)

  beforeEach(async () => {
    await addTestUserAsync(store, USER_A)
    await addTestUserAsync(store, 'admin@example.com', { isAdmin: true })
  })

  it('requires login', async () => {
    loginAs(authMock, null)

    expect((await GET()).status).toBe(401)
  })

  it('answers 403 for an email that is not a user', async () => {
    loginAs(authMock, 'stranger@example.com')

    expect((await GET()).status).toBe(403)
  })

  it('returns the email and that a normal user is not an admin', async () => {
    loginAs(authMock, USER_A)

    const res = await GET()

    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ email: USER_A, isAdmin: false, hasPassword: false })
  })

  it('returns that the admin is an admin', async () => {
    loginAs(authMock, 'admin@example.com')

    expect(await (await GET()).json()).toEqual({ email: 'admin@example.com', isAdmin: true, hasPassword: false })
  })

  it('returns hasPassword true once a password hash is set', async () => {
    const ann = await store.users.getByEmailAsync(USER_A)
    await store.users.setPasswordHashAsync(ann!.id, 'scrypt$00$00')
    loginAs(authMock, USER_A)

    expect(await (await GET()).json()).toEqual({ email: USER_A, isAdmin: false, hasPassword: true })
  })
})
