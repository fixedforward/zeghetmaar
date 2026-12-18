// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { NextRequest } from 'next/server'
import { useMemoryMongoStore } from './helpers/memoryMongo'
import type { AppStore } from '../lib/store/types'
import type { UsefulLink } from '../types'

const { authMock, store } = vi.hoisted(() => ({
  authMock: vi.fn(),
  store: {} as AppStore,
}))

vi.mock('@/auth', () => ({ auth: authMock }))
vi.mock('@/app/lib/store', () => ({ store }))

import { GET, POST, PUT, DELETE } from '../api/useful-links/route'

const request = (method: string, body: unknown) =>
  new NextRequest('http://localhost/api/useful-links', { method, body: JSON.stringify(body) })

describe('/api/useful-links', () => {
  useMemoryMongoStore(store)

  let link: UsefulLink

  beforeEach(async () => {
    authMock.mockResolvedValue({ user: { email: 'me@example.com' } })
    ;[link] = await store.usefulLinks.addAsync('Woordenboek', 'https://www.vandale.nl/')
  })

  it('requires login', async () => {
    authMock.mockResolvedValue(null)

    expect((await GET()).status).toBe(401)
    expect((await POST(request('POST', { url: 'https://a.nl' }))).status).toBe(401)
    expect((await PUT(request('PUT', { id: link.id, title: 'x' }))).status).toBe(401)
    expect((await DELETE(request('DELETE', { id: link.id }))).status).toBe(401)
    expect(await store.usefulLinks.getAllAsync()).toEqual([link])
  })

  it('GET returns the stored links', async () => {
    expect(await (await GET()).json()).toEqual({ links: [link] })
  })

  it('POST adds the link at the end', async () => {
    const { links } = await (await POST(request('POST', { title: ' Taalunie ', url: ' https://taalunie.org ' }))).json()

    expect(links).toHaveLength(2)
    expect(links[0]).toEqual(link)
    expect(links[1]).toMatchObject({ title: 'Taalunie', url: 'https://taalunie.org' })
    expect(await store.usefulLinks.getAllAsync()).toEqual(links)
  })

  it('POST uses the URL as name when no name is given', async () => {
    const { links } = await (await POST(request('POST', { url: 'https://taalunie.org' }))).json()

    expect(links[1].title).toBe('https://taalunie.org')
  })

  it('POST rejects a link that is not http(s)', async () => {
    expect((await POST(request('POST', { url: 'javascript:alert(1)' }))).status).toBe(400)
    expect((await POST(request('POST', { url: 'geen link' }))).status).toBe(400)
    expect(await store.usefulLinks.getAllAsync()).toEqual([link])
  })

  it('PUT changes the name and the link', async () => {
    const { links } = await (await PUT(request('PUT', { id: link.id, title: 'Van Dale', url: 'https://vandale.nl' }))).json()

    expect(links).toEqual([{ ...link, title: 'Van Dale', url: 'https://vandale.nl' }])
  })

  it('PUT rejects an empty name or a bad link', async () => {
    expect((await PUT(request('PUT', { id: link.id, title: ' ' }))).status).toBe(400)
    expect((await PUT(request('PUT', { id: link.id, url: 'ftp://x' }))).status).toBe(400)
    expect(await store.usefulLinks.getAllAsync()).toEqual([link])
  })

  it('DELETE removes the link', async () => {
    const { links } = await (await DELETE(request('DELETE', { id: link.id }))).json()

    expect(links).toEqual([])
    expect(await store.usefulLinks.getAllAsync()).toEqual([])
  })
})
