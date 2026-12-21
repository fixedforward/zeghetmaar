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

import { GET, POST, PUT, DELETE } from '../api/luisteren/route'

const request = (method: string, body: unknown) =>
  new NextRequest('http://localhost/api/luisteren', { method, body: JSON.stringify(body), headers: { 'Content-Type': 'application/json' } })

const YOUTUBE = 'https://www.youtube.com/watch?v=abc123'

describe('/api/luisteren', () => {
  useMemoryMongoStore(store, storeForUser)

  let ann: AppUser
  let bob: AppUser

  beforeEach(async () => {
    ann = await addTestUserAsync(store, USER_A)
    bob = await addTestUserAsync(store, USER_B)
    loginAs(authMock, USER_A)
  })

  const linksOf = (user: AppUser) => storeForUser(user.id).listeningLinks.getAllAsync()

  it('requires login', async () => {
    loginAs(authMock, null)

    expect((await GET()).status).toBe(401)
    expect((await POST(request('POST', { url: YOUTUBE }))).status).toBe(401)
    expect((await PUT(request('PUT', { id: 'l1', positionSeconds: 5 }))).status).toBe(401)
    expect((await DELETE(request('DELETE', { id: 'l1' }))).status).toBe(401)
    expect(await linksOf(ann)).toEqual([])
  })

  it('answers 403 for a logged-in email that is not a user', async () => {
    loginAs(authMock, 'stranger@example.com')

    expect((await GET()).status).toBe(403)
    expect((await POST(request('POST', { url: YOUTUBE }))).status).toBe(403)
    expect((await PUT(request('PUT', { id: 'l1', positionSeconds: 5 }))).status).toBe(403)
    expect((await DELETE(request('DELETE', { id: 'l1' }))).status).toBe(403)
  })

  it('POST adds the link for the logged-in user only', async () => {
    const { links } = await (await POST(request('POST', { title: ' Journaal ', url: YOUTUBE }))).json()

    expect(links).toHaveLength(1)
    expect(links[0]).toMatchObject({ title: 'Journaal', url: YOUTUBE })
    expect(await linksOf(ann)).toEqual(links)
    expect(await linksOf(bob)).toEqual([])
  })

  it('does not show a link to another user, and another user cannot change or delete it', async () => {
    const [link] = await storeForUser(ann.id).listeningLinks.addAsync('Journaal', YOUTUBE)
    loginAs(authMock, USER_B)

    expect(await (await GET()).json()).toEqual({ links: [] })
    await PUT(request('PUT', { id: link.id, positionSeconds: 99 }))
    await DELETE(request('DELETE', { id: link.id }))

    expect(await linksOf(ann)).toEqual([link])
    expect(await linksOf(bob)).toEqual([])
  })

  it('PUT and DELETE change your own link', async () => {
    const [link] = await storeForUser(ann.id).listeningLinks.addAsync('Journaal', YOUTUBE)

    const updated = await (await PUT(request('PUT', { id: link.id, positionSeconds: 90 }))).json()
    expect(updated.links[0]).toMatchObject({ id: link.id, positionSeconds: 90 })

    expect(await (await DELETE(request('DELETE', { id: link.id }))).json()).toEqual({ links: [] })
  })

  it('POST rejects a link that is not from YouTube', async () => {
    expect((await POST(request('POST', { url: 'https://example.com/v' }))).status).toBe(400)
    expect(await linksOf(ann)).toEqual([])
  })
})
