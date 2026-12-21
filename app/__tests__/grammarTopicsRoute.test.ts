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

import { GET, POST, PUT, DELETE } from '../api/grammar-topics/route'

const request = (method: string, body: unknown) =>
  new NextRequest('http://localhost/api/grammar-topics', { method, body: JSON.stringify(body) })

describe('/api/grammar-topics', () => {
  useMemoryMongoStore(store, storeForUser)

  let ann: AppUser
  let bob: AppUser

  beforeEach(async () => {
    ann = await addTestUserAsync(store, USER_A)
    bob = await addTestUserAsync(store, USER_B)
    loginAs(authMock, USER_A)
  })

  it('answers 403 for a logged-in email that is not a user', async () => {
    loginAs(authMock, 'stranger@example.com')

    expect((await GET()).status).toBe(403)
    expect((await POST(request('POST', { title: 'a', text: 'x' }))).status).toBe(403)
    expect((await PUT(request('PUT', { id: 't1', text: 'x' }))).status).toBe(403)
    expect((await DELETE(request('DELETE', { id: 't1' }))).status).toBe(403)
  })

  it('does not show a topic to another user, and another user cannot change or delete it', async () => {
    const [topic] = await storeForUser(ann.id).grammarTopics.addAsync('De en het', 'het huis')
    loginAs(authMock, USER_B)

    expect(await (await GET()).json()).toEqual({ topics: [] })
    await PUT(request('PUT', { id: topic.id, text: 'gehackt' }))
    await DELETE(request('DELETE', { id: topic.id }))
    await POST(request('POST', { title: 'Van Bob', text: 'x' }))

    expect(await storeForUser(ann.id).grammarTopics.getAllAsync()).toEqual([topic])
    expect((await storeForUser(bob.id).grammarTopics.getAllAsync()).map(t => t.title)).toEqual(['Van Bob'])
  })

  it('requires login', async () => {
    loginAs(authMock, null)

    expect((await GET()).status).toBe(401)
    expect((await POST(request('POST', { title: 'a', text: 'x' }))).status).toBe(401)
    expect((await PUT(request('PUT', { id: 't1', text: 'x' }))).status).toBe(401)
    expect((await DELETE(request('DELETE', { id: 't1' }))).status).toBe(401)
    expect(await storeForUser(ann.id).grammarTopics.getAllAsync()).toEqual([])
  })

  it('adds, edits and deletes a topic, apart from the notes', async () => {
    await storeForUser(ann.id).notes.addAsync('Notitie', 'blijft staan')

    const [topic] = (await (await POST(request('POST', { title: ' De en het ', text: ' het huis ' }))).json()).topics
    expect(topic).toMatchObject({ title: 'De en het', text: 'het huis' })

    const [edited] = (await (await PUT(request('PUT', { id: topic.id, text: 'het huis, de tafel' }))).json()).topics
    expect(edited).toMatchObject({ id: topic.id, text: 'het huis, de tafel' })
    expect((await (await GET()).json()).topics).toEqual([edited])

    expect((await (await DELETE(request('DELETE', { id: topic.id }))).json()).topics).toEqual([])
    expect((await storeForUser(ann.id).notes.getAllAsync()).map(n => n.title)).toEqual(['Notitie'])
  })

  it('refuses an empty explanation and a missing id', async () => {

    expect((await POST(request('POST', { title: 'De en het', text: '  ' }))).status).toBe(400)
    expect((await PUT(request('PUT', { text: 'x' }))).status).toBe(400)
    expect((await DELETE(request('DELETE', {}))).status).toBe(400)
  })
})
