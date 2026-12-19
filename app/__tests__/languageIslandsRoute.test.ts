// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { NextRequest } from 'next/server'
import { useMemoryMongoStore } from './helpers/memoryMongo'
import type { AppStore } from '../lib/store/types'
import type { LanguageIsland } from '../types'

const { authMock, store } = vi.hoisted(() => ({
  authMock: vi.fn(),
  store: {} as AppStore,
}))

vi.mock('@/auth', () => ({ auth: authMock }))
vi.mock('@/app/lib/store', () => ({ store }))

import { GET, POST, PUT, DELETE } from '../api/language-islands/route'

const request = (method: string, body: unknown) =>
  new NextRequest('http://localhost/api/language-islands', { method, body: JSON.stringify(body) })

describe('/api/language-islands', () => {
  useMemoryMongoStore(store)

  let island: LanguageIsland

  beforeEach(async () => {
    authMock.mockResolvedValue({ user: { email: 'me@example.com' } })
    const [added] = await store.languageIslands.addAsync('I work from home on Fridays')
    ;[island] = await store.languageIslands.updateAsync(added.id, { options: ['Ik werk vrijdags thuis.'] })
  })

  it('requires login', async () => {
    authMock.mockResolvedValue(null)

    expect((await GET()).status).toBe(401)
    expect((await POST(request('POST', { english: 'Hi' }))).status).toBe(401)
    expect((await PUT(request('PUT', { id: island.id, options: [] }))).status).toBe(401)
    expect((await DELETE(request('DELETE', { id: island.id }))).status).toBe(401)
    expect(await store.languageIslands.getAllAsync()).toEqual([island])
  })

  it('GET returns the stored islands', async () => {
    expect(await (await GET()).json()).toEqual({ islands: [island] })
  })

  it('POST adds the trimmed phrase first, without options', async () => {
    const { islands } = await (await POST(request('POST', { english: '  See you later  ' }))).json()

    expect(islands).toHaveLength(2)
    expect(islands[0]).toMatchObject({ english: 'See you later', options: [] })
    expect(islands[1]).toEqual(island)
    expect(await store.languageIslands.getAllAsync()).toEqual(islands)
  })

  it('POST saves the options too, trimmed, without empty ones or duplicates', async () => {
    const { islands } = await (await POST(request('POST', { english: 'See you later', options: [' Tot straks. ', '', 'tot straks.', 'Doei!'] }))).json()

    expect(islands[0]).toMatchObject({ english: 'See you later', options: ['Tot straks.', 'Doei!'] })
  })

  it('POST rejects options that are not a list of strings', async () => {
    expect((await POST(request('POST', { english: 'Hi', options: 'Hoi' }))).status).toBe(400)
    expect((await POST(request('POST', { english: 'Hi', options: [1] }))).status).toBe(400)
    expect(await store.languageIslands.getAllAsync()).toEqual([island])
  })

  it('POST rejects an empty phrase', async () => {
    expect((await POST(request('POST', { english: '  ' }))).status).toBe(400)
    expect(await store.languageIslands.getAllAsync()).toEqual([island])
  })

  it('PUT replaces the options of that island', async () => {
    const res = await PUT(request('PUT', { id: island.id, options: [' Ik werk thuis op vrijdag. '] }))

    const expected = [{ ...island, options: ['Ik werk thuis op vrijdag.'] }]
    expect((await res.json()).islands).toEqual(expected)
    expect(await store.languageIslands.getAllAsync()).toEqual(expected)
  })

  it('PUT changes the English phrase and keeps the options', async () => {
    const res = await PUT(request('PUT', { id: island.id, english: 'I work from home' }))

    expect((await res.json()).islands).toEqual([{ ...island, english: 'I work from home' }])
  })

  it('PUT rejects options that are not non-empty strings', async () => {
    expect((await PUT(request('PUT', { id: island.id, options: ['ok', ''] }))).status).toBe(400)
    expect((await PUT(request('PUT', { id: island.id, options: 'ok' }))).status).toBe(400)
    expect((await PUT(request('PUT', { options: ['ok'] }))).status).toBe(400)
    expect(await store.languageIslands.getAllAsync()).toEqual([island])
  })

  it('PUT with an unknown id changes nothing', async () => {
    const res = await PUT(request('PUT', { id: 'nope', options: ['x'] }))

    expect((await res.json()).islands).toEqual([island])
  })

  it('DELETE removes the island', async () => {
    const res = await DELETE(request('DELETE', { id: island.id }))

    expect((await res.json()).islands).toEqual([])
    expect(await store.languageIslands.getAllAsync()).toEqual([])
  })

  it('returns 500 when the store fails', async () => {
    vi.spyOn(store.languageIslands, 'getAllAsync').mockRejectedValueOnce(new Error('db down'))
    vi.spyOn(console, 'error').mockImplementation(() => {})

    expect((await GET()).status).toBe(500)
  })
})
