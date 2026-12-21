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

import { GET, POST, PUT, DELETE } from '../api/words/route'

const request = (method: string, body: unknown) =>
  new NextRequest('http://localhost/api/words', { method, body: JSON.stringify(body), headers: { 'Content-Type': 'application/json' } })

const newPhrase = (word: string) => ({
  word,
  normalizedWord: word.toLowerCase(),
  meanings: [{ translation: 'iets', examples: [] }],
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
})

const body = (word: string) => ({ word, meanings: [{ translation: 'iets', examples: [] }] })

describe('/api/words', () => {
  useMemoryMongoStore(store, storeForUser)

  let ann: AppUser
  let bob: AppUser

  beforeEach(async () => {
    ann = await addTestUserAsync(store, USER_A)
    bob = await addTestUserAsync(store, USER_B)
    loginAs(authMock, USER_A)
  })

  const wordsOf = async (user: AppUser) => (await storeForUser(user.id).phrases.getAllAsync()).map(p => p.word)

  it('requires login', async () => {
    loginAs(authMock, null)

    expect((await GET()).status).toBe(401)
    expect((await POST(request('POST', body('fiets')))).status).toBe(401)
    expect((await PUT(request('PUT', { id: 'w1', word: 'x' }))).status).toBe(401)
    expect((await DELETE(request('DELETE', { id: 'w1' }))).status).toBe(401)
    expect(await wordsOf(ann)).toEqual([])
  })

  it('answers 403 for a logged-in email that is not a user', async () => {
    loginAs(authMock, 'stranger@example.com')

    expect((await GET()).status).toBe(403)
    expect((await POST(request('POST', body('fiets')))).status).toBe(403)
    expect((await PUT(request('PUT', { id: 'w1', word: 'x' }))).status).toBe(403)
    expect((await DELETE(request('DELETE', { id: 'w1' }))).status).toBe(403)
  })

  it('GET returns only the phrases of the logged-in user', async () => {
    await storeForUser(ann.id).phrases.insertAsync(newPhrase('fiets'))
    await storeForUser(bob.id).phrases.insertAsync(newPhrase('brood'))

    expect((await (await GET()).json()).map((p: { word: string }) => p.word)).toEqual(['fiets'])
    loginAs(authMock, USER_B)
    expect((await (await GET()).json()).map((p: { word: string }) => p.word)).toEqual(['brood'])
  })

  it('POST adds the phrase for the logged-in user only', async () => {
    const res = await POST(request('POST', body(' Fiets ')))

    expect(res.status).toBe(201)
    expect(await wordsOf(ann)).toEqual(['Fiets'])
    expect(await wordsOf(bob)).toEqual([])
  })

  it('POST allows a phrase another user has too, but not a second one of your own', async () => {
    await storeForUser(bob.id).phrases.insertAsync(newPhrase('fiets'))

    expect((await POST(request('POST', body('fiets')))).status).toBe(201)
    expect((await POST(request('POST', body('Fiets')))).status).toBe(409)
    expect(await wordsOf(ann)).toEqual(['fiets'])
    expect(await wordsOf(bob)).toEqual(['fiets'])
  })

  it('PUT changes your own phrase', async () => {
    const phrase = await storeForUser(ann.id).phrases.insertAsync(newPhrase('fiets'))

    const res = await PUT(request('PUT', { id: phrase.id, word: 'brommer' }))

    expect(res.status).toBe(200)
    expect(await wordsOf(ann)).toEqual(['brommer'])
  })

  it('PUT with the id of another user\'s phrase answers 404 and changes nothing', async () => {
    const phrase = await storeForUser(ann.id).phrases.insertAsync(newPhrase('fiets'))
    loginAs(authMock, USER_B)

    const res = await PUT(request('PUT', { id: phrase.id, word: 'gehackt' }))

    expect(res.status).toBe(404)
    expect(await storeForUser(ann.id).phrases.getAllAsync()).toEqual([phrase])
  })

  it('DELETE deletes your own phrase', async () => {
    const phrase = await storeForUser(ann.id).phrases.insertAsync(newPhrase('fiets'))

    const res = await DELETE(request('DELETE', { id: phrase.id }))

    expect(res.status).toBe(200)
    expect(await wordsOf(ann)).toEqual([])
  })

  it('DELETE answers 404 when the phrase does not exist', async () => {
    expect((await DELETE(request('DELETE', { id: 'nope' }))).status).toBe(404)
  })

  it('DELETE with the id of another user\'s phrase answers 404 and keeps it', async () => {
    const phrase = await storeForUser(ann.id).phrases.insertAsync(newPhrase('fiets'))
    loginAs(authMock, USER_B)

    expect((await DELETE(request('DELETE', { id: phrase.id }))).status).toBe(404)
    expect(await storeForUser(ann.id).phrases.getAllAsync()).toEqual([phrase])
  })
})
