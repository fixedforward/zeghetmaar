// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { NextRequest } from 'next/server'
import { useMemoryMongoStore } from './helpers/memoryMongo'
import { USER_A, USER_B, addTestUserAsync, loginAs } from './helpers/testUsers'
import type { AppStore, AppUser, UserStore } from '../lib/store/types'

const { authMock, store, storeForUser } = vi.hoisted(() => ({
  authMock: vi.fn(),
  store: {} as AppStore,
  storeForUser: vi.fn<(userId: string) => UserStore>(),
}))

vi.mock('@/auth', () => ({ auth: authMock }))
vi.mock('@/app/lib/store', () => ({ store, storeForUser }))

import { PUT, DELETE } from '../api/tags/route'

const request = (method: string, body: unknown) =>
  new NextRequest('http://localhost/api/tags', { method, body: JSON.stringify(body), headers: { 'Content-Type': 'application/json' } })

const newPhrase = (word: string, tags: string[]) => ({
  word,
  normalizedWord: word.toLowerCase(),
  meanings: [{ translation: 'iets', examples: [] }],
  tags,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
})

describe('/api/tags', () => {
  useMemoryMongoStore(store, storeForUser)

  let ann: AppUser
  let bob: AppUser

  beforeEach(async () => {
    ann = await addTestUserAsync(store, USER_A)
    bob = await addTestUserAsync(store, USER_B)
    loginAs(authMock, USER_A)
  })

  const tagsOf = async (user: AppUser) => (await storeForUser(user.id).phrases.getAllAsync()).map(p => p.tags)

  beforeEach(async () => {
    await storeForUser(ann.id).phrases.insertAsync(newPhrase('fiets', ['verkeer']))
    await storeForUser(bob.id).phrases.insertAsync(newPhrase('fiets', ['verkeer']))
  })

  it('requires login', async () => {
    loginAs(authMock, null)

    expect((await PUT(request('PUT', { oldTag: 'verkeer', newTag: 'weg' }))).status).toBe(401)
    expect((await DELETE(request('DELETE', { tag: 'verkeer' }))).status).toBe(401)
    expect(await tagsOf(ann)).toEqual([['verkeer']])
  })

  it('answers 403 for a logged-in email that is not a user', async () => {
    loginAs(authMock, 'stranger@example.com')

    expect((await PUT(request('PUT', { oldTag: 'verkeer', newTag: 'weg' }))).status).toBe(403)
    expect((await DELETE(request('DELETE', { tag: 'verkeer' }))).status).toBe(403)
  })

  it('PUT renames the tag on your own phrases only', async () => {
    const res = await PUT(request('PUT', { oldTag: 'verkeer', newTag: 'weg' }))

    expect(await res.json()).toEqual({ ok: true, updated: 1 })
    expect(await tagsOf(ann)).toEqual([['weg']])
    expect(await tagsOf(bob)).toEqual([['verkeer']])
  })

  it('DELETE removes the tag from your own phrases only', async () => {
    const res = await DELETE(request('DELETE', { tag: 'verkeer' }))

    expect(await res.json()).toEqual({ ok: true, updated: 1 })
    expect(await tagsOf(ann)).toEqual([undefined])
    expect(await tagsOf(bob)).toEqual([['verkeer']])
  })
})
