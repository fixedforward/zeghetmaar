// @vitest-environment node
import { describe, it, expect, vi } from 'vitest'
import { NextRequest } from 'next/server'
import { useMemoryMongoStore } from './helpers/memoryMongo'
import type { AppStore } from '../lib/store/types'

const { authMock, store } = vi.hoisted(() => ({
  authMock: vi.fn(),
  store: {} as AppStore,
}))

vi.mock('@/auth', () => ({ auth: authMock }))
vi.mock('@/app/lib/store', () => ({ store }))

import { GET, POST, PUT, DELETE } from '../api/grammar-topics/route'

const request = (method: string, body: unknown) =>
  new NextRequest('http://localhost/api/grammar-topics', { method, body: JSON.stringify(body) })

describe('/api/grammar-topics', () => {
  useMemoryMongoStore(store)

  it('requires login', async () => {
    authMock.mockResolvedValue(null)

    expect((await GET()).status).toBe(401)
    expect((await POST(request('POST', { title: 'a', text: 'x' }))).status).toBe(401)
    expect((await PUT(request('PUT', { id: 't1', text: 'x' }))).status).toBe(401)
    expect((await DELETE(request('DELETE', { id: 't1' }))).status).toBe(401)
    expect(await store.grammarTopics.getAllAsync()).toEqual([])
  })

  it('adds, edits and deletes a topic, apart from the notes', async () => {
    authMock.mockResolvedValue({ user: { email: 'me@example.com' } })
    await store.notes.addAsync('Notitie', 'blijft staan')

    const [topic] = (await (await POST(request('POST', { title: ' De en het ', text: ' het huis ' }))).json()).topics
    expect(topic).toMatchObject({ title: 'De en het', text: 'het huis' })

    const [edited] = (await (await PUT(request('PUT', { id: topic.id, text: 'het huis, de tafel' }))).json()).topics
    expect(edited).toMatchObject({ id: topic.id, text: 'het huis, de tafel' })
    expect((await (await GET()).json()).topics).toEqual([edited])

    expect((await (await DELETE(request('DELETE', { id: topic.id }))).json()).topics).toEqual([])
    expect((await store.notes.getAllAsync()).map(n => n.title)).toEqual(['Notitie'])
  })

  it('refuses an empty explanation and a missing id', async () => {
    authMock.mockResolvedValue({ user: { email: 'me@example.com' } })

    expect((await POST(request('POST', { title: 'De en het', text: '  ' }))).status).toBe(400)
    expect((await PUT(request('PUT', { text: 'x' }))).status).toBe(400)
    expect((await DELETE(request('DELETE', {}))).status).toBe(400)
  })
})
