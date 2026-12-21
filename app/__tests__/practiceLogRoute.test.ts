// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { NextRequest } from 'next/server'
import { useMemoryMongoStore } from './helpers/memoryMongo'
import { USER_A, USER_B, addTestUserAsync, loginAs } from './helpers/testUsers'
import type { AppStore, AppUser } from '../lib/store/types'

const { authMock, store, storeForUser } = vi.hoisted(() => ({
  authMock: vi.fn(),
  store: {} as AppStore,
  storeForUser: vi.fn(),
}))

vi.mock('@/auth', () => ({ auth: authMock }))
vi.mock('@/app/lib/store', () => ({ store, storeForUser }))

import { GET, POST, DELETE } from '../api/practice-log/[type]/route'

const params = (type: string) => ({ params: Promise.resolve({ type }) })
const URL = 'http://localhost/api/practice-log/taaleilanden'
const request = (method: string, body?: unknown) =>
  new NextRequest(URL, { method, body: body === undefined ? undefined : JSON.stringify(body), headers: { 'Content-Type': 'application/json' } })

describe('/api/practice-log/[type]', () => {
  useMemoryMongoStore(store, storeForUser)

  let ann: AppUser
  let bob: AppUser

  beforeEach(async () => {
    ann = await addTestUserAsync(store, USER_A)
    bob = await addTestUserAsync(store, USER_B)
    loginAs(authMock, USER_A)
  })

  const datesOf = (user: AppUser) => storeForUser(user.id).practiceLog.getDatesAsync('taaleilanden')

  it('requires login', async () => {
    loginAs(authMock, null)

    expect((await GET(request('GET'), params('taaleilanden'))).status).toBe(401)
    expect((await POST(request('POST', { date: '2026-01-02' }), params('taaleilanden'))).status).toBe(401)
    expect((await DELETE(request('DELETE', { date: '2026-01-02' }), params('taaleilanden'))).status).toBe(401)
    expect(await datesOf(ann)).toEqual([])
  })

  it('answers 403 for a logged-in email that is not a user', async () => {
    loginAs(authMock, 'stranger@example.com')

    expect((await GET(request('GET'), params('taaleilanden'))).status).toBe(403)
    expect((await POST(request('POST', { date: '2026-01-02' }), params('taaleilanden'))).status).toBe(403)
    expect((await DELETE(request('DELETE', { date: '2026-01-02' }), params('taaleilanden'))).status).toBe(403)
  })

  it('POST marks a day for the logged-in user only', async () => {
    const res = await POST(request('POST', { date: '2026-01-02' }), params('taaleilanden'))

    expect(await res.json()).toEqual({ dates: ['2026-01-02'] })
    expect(await datesOf(ann)).toEqual(['2026-01-02'])
    expect(await datesOf(bob)).toEqual([])
  })

  it('GET does not show the days of another user', async () => {
    await storeForUser(ann.id).practiceLog.markDateAsync('taaleilanden', '2026-01-02')
    loginAs(authMock, USER_B)

    expect(await (await GET(request('GET'), params('taaleilanden'))).json()).toEqual({ dates: [] })
    loginAs(authMock, USER_A)
    expect(await (await GET(request('GET'), params('taaleilanden'))).json()).toEqual({ dates: ['2026-01-02'] })
  })

  it('DELETE only undoes a day of your own', async () => {
    await storeForUser(ann.id).practiceLog.markDateAsync('taaleilanden', '2026-01-02')
    await storeForUser(bob.id).practiceLog.markDateAsync('taaleilanden', '2026-01-02')

    const res = await DELETE(request('DELETE', { date: '2026-01-02' }), params('taaleilanden'))

    expect(await res.json()).toEqual({ dates: [] })
    expect(await datesOf(ann)).toEqual([])
    expect(await datesOf(bob)).toEqual(['2026-01-02'])
  })

  it('refuses an unknown type and a bad date', async () => {
    expect((await GET(request('GET'), params('nope'))).status).toBe(400)
    expect((await POST(request('POST', { date: 'gisteren' }), params('taaleilanden'))).status).toBe(400)
    expect(await datesOf(ann)).toEqual([])
  })
})
