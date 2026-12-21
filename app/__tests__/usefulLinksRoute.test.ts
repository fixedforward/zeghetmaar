// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { NextRequest } from 'next/server'
import { useMemoryMongoStore } from './helpers/memoryMongo'
import { USER_A, USER_B, addTestUserAsync, loginAs } from './helpers/testUsers'
import type { AppStore, AppUser, UserStore } from '../lib/store/types'
import type { UsefulLink } from '../types'

const { authMock, store, storeForUser } = vi.hoisted(() => ({
  authMock: vi.fn(),
  store: {} as AppStore,
  storeForUser: vi.fn<(userId: string) => UserStore>(),
}))

vi.mock('@/auth', () => ({ auth: authMock }))
vi.mock('@/app/lib/store', () => ({ store, storeForUser }))

import { GET, POST, PUT, DELETE } from '../api/useful-links/route'

const request = (method: string, body: unknown) =>
  new NextRequest('http://localhost/api/useful-links', { method, body: JSON.stringify(body) })

describe('/api/useful-links', () => {
  useMemoryMongoStore(store, storeForUser)

  let ann: AppUser
  let bob: AppUser
  let link: UsefulLink

  beforeEach(async () => {
    ann = await addTestUserAsync(store, USER_A)
    bob = await addTestUserAsync(store, USER_B)
    loginAs(authMock, USER_A)
    ;[link] = await storeForUser(ann.id).usefulLinks.addAsync('Woordenboek', 'https://www.vandale.nl/')
  })

  it('answers 403 for a logged-in email that is not a user', async () => {
    loginAs(authMock, 'stranger@example.com')

    expect((await GET()).status).toBe(403)
    expect((await POST(request('POST', { url: 'https://a.nl' }))).status).toBe(403)
    expect((await PUT(request('PUT', { id: link.id, title: 'x' }))).status).toBe(403)
    expect((await DELETE(request('DELETE', { id: link.id }))).status).toBe(403)
  })

  it('does not show a link to another user, and another user cannot change or delete it', async () => {
    loginAs(authMock, USER_B)

    expect(await (await GET()).json()).toEqual({ links: [] })
    await PUT(request('PUT', { id: link.id, title: 'gehackt' }))
    await DELETE(request('DELETE', { id: link.id }))
    await POST(request('POST', { title: 'Van Bob', url: 'https://bob.nl' }))

    expect(await storeForUser(ann.id).usefulLinks.getAllAsync()).toEqual([link])
    expect((await storeForUser(bob.id).usefulLinks.getAllAsync()).map(l => l.title)).toEqual(['Van Bob'])
  })

  it('requires login', async () => {
    loginAs(authMock, null)

    expect((await GET()).status).toBe(401)
    expect((await POST(request('POST', { url: 'https://a.nl' }))).status).toBe(401)
    expect((await PUT(request('PUT', { id: link.id, title: 'x' }))).status).toBe(401)
    expect((await DELETE(request('DELETE', { id: link.id }))).status).toBe(401)
    expect(await storeForUser(ann.id).usefulLinks.getAllAsync()).toEqual([link])
  })

  it('GET returns the stored links', async () => {
    expect(await (await GET()).json()).toEqual({ links: [link] })
  })

  it('POST adds the link at the end', async () => {
    const { links } = await (await POST(request('POST', { title: ' Taalunie ', url: ' https://taalunie.org ' }))).json()

    expect(links).toHaveLength(2)
    expect(links[0]).toEqual(link)
    expect(links[1]).toMatchObject({ title: 'Taalunie', url: 'https://taalunie.org' })
    expect(await storeForUser(ann.id).usefulLinks.getAllAsync()).toEqual(links)
  })

  it('POST uses the URL as name when no name is given', async () => {
    const { links } = await (await POST(request('POST', { url: 'https://taalunie.org' }))).json()

    expect(links[1].title).toBe('https://taalunie.org')
  })

  it('POST rejects a link that is not http(s)', async () => {
    expect((await POST(request('POST', { url: 'javascript:alert(1)' }))).status).toBe(400)
    expect((await POST(request('POST', { url: 'geen link' }))).status).toBe(400)
    expect(await storeForUser(ann.id).usefulLinks.getAllAsync()).toEqual([link])
  })

  it('PUT changes the name and the link', async () => {
    const { links } = await (await PUT(request('PUT', { id: link.id, title: 'Van Dale', url: 'https://vandale.nl' }))).json()

    expect(links).toEqual([{ ...link, title: 'Van Dale', url: 'https://vandale.nl' }])
  })

  it('PUT rejects an empty name or a bad link', async () => {
    expect((await PUT(request('PUT', { id: link.id, title: ' ' }))).status).toBe(400)
    expect((await PUT(request('PUT', { id: link.id, url: 'ftp://x' }))).status).toBe(400)
    expect(await storeForUser(ann.id).usefulLinks.getAllAsync()).toEqual([link])
  })

  it('DELETE removes the link', async () => {
    const { links } = await (await DELETE(request('DELETE', { id: link.id }))).json()

    expect(links).toEqual([])
    expect(await storeForUser(ann.id).usefulLinks.getAllAsync()).toEqual([])
  })
})
