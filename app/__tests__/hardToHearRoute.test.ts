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

import { GET, POST, DELETE } from '../api/luisteren/hard-to-hear/route'

const URL = 'http://localhost/api/luisteren/hard-to-hear'
const jsonRequest = (method: string, body: unknown) =>
  new NextRequest(URL, { method, body: JSON.stringify(body), headers: { 'Content-Type': 'application/json' } })
const getRequest = (video: string) => new NextRequest(`${URL}?video=${encodeURIComponent(video)}`)

describe('/api/luisteren/hard-to-hear', () => {
  useMemoryMongoStore(store, storeForUser)

  let ann: AppUser
  let bob: AppUser

  beforeEach(async () => {
    ann = await addTestUserAsync(store, USER_A)
    bob = await addTestUserAsync(store, USER_B)
    loginAs(authMock, USER_A)
  })

  const linesOf = (user: AppUser, video = 'Het Journaal') => storeForUser(user.id).hardToHear.getForVideoAsync(video)

  it('requires login', async () => {
    loginAs(authMock, null)

    expect((await GET(getRequest('Journaal'))).status).toBe(401)
    expect((await POST(jsonRequest('POST', { video: 'Journaal', text: 'a', seconds: 1, endSeconds: 2 }))).status).toBe(401)
    expect((await DELETE(jsonRequest('DELETE', { video: 'Journaal', id: 'h1' }))).status).toBe(401)
    expect(await linesOf(ann, 'Journaal')).toEqual([])
  })

  it('answers 403 for a logged-in email that is not a user', async () => {
    loginAs(authMock, 'stranger@example.com')

    expect((await GET(getRequest('Journaal'))).status).toBe(403)
    expect((await POST(jsonRequest('POST', { video: 'Journaal', text: 'a', seconds: 1, endSeconds: 2 }))).status).toBe(403)
    expect((await DELETE(jsonRequest('DELETE', { video: 'Journaal', id: 'h1' }))).status).toBe(403)
  })

  it('GET returns the lines of the video, and none of another user', async () => {
    const [line] = await storeForUser(ann.id).hardToHear.addAsync('Het Journaal', 'Dat zie je wel vaker.', 12.5, 14)

    const res = await GET(getRequest('Het Journaal'))

    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ phrases: [line] })
    loginAs(authMock, USER_B)
    expect(await (await GET(getRequest('Het Journaal'))).json()).toEqual({ phrases: [] })
  })

  it('GET without a video is a 400', async () => {
    expect((await GET(new NextRequest(URL))).status).toBe(400)
  })

  it('POST adds the trimmed line for the logged-in user only', async () => {
    const res = await POST(jsonRequest('POST', { video: 'Het Journaal', text: '  Dat zie je wel vaker. ', seconds: 12.5, endSeconds: 14 }))

    expect(res.status).toBe(200)
    expect(await linesOf(ann)).toMatchObject([{ text: 'Dat zie je wel vaker.', seconds: 12.5, endSeconds: 14 }])
    expect(await linesOf(bob)).toEqual([])
  })

  it.each([
    [{ text: 'a', seconds: 1, endSeconds: 2 }],
    [{ video: 'v', seconds: 1, endSeconds: 2 }],
    [{ video: 'v', text: 'a', seconds: -1, endSeconds: 2 }],
    [{ video: 'v', text: 'a', seconds: '1', endSeconds: 2 }],
    [{ video: 'v', text: 'a', seconds: 1, endSeconds: -2 }],
  ])('POST rejects %j', async body => {
    expect((await POST(jsonRequest('POST', body))).status).toBe(400)
    expect(await linesOf(ann, 'v')).toEqual([])
  })

  it('POST takes a line without an end, as sent by a tab opened before the end was stored', async () => {
    const res = await POST(jsonRequest('POST', { video: 'v', text: 'a', seconds: 3 }))

    expect(res.status).toBe(200)
    expect(await linesOf(ann, 'v')).toMatchObject([{ text: 'a', seconds: 3 }])
  })

  it('POST uses the start as the end when the subtitle line ends before it starts', async () => {
    await POST(jsonRequest('POST', { video: 'v', text: 'a', seconds: 3, endSeconds: 2 }))

    expect(await linesOf(ann, 'v')).toMatchObject([{ seconds: 3, endSeconds: 3 }])
  })

  it('DELETE removes your own line by id', async () => {
    const [line] = await storeForUser(ann.id).hardToHear.addAsync('Het Journaal', 'a', 1, 2)

    const res = await DELETE(jsonRequest('DELETE', { video: 'Het Journaal', id: line.id }))

    expect(res.status).toBe(200)
    expect(await linesOf(ann)).toEqual([])
  })

  it('DELETE cannot remove the line of another user', async () => {
    const [line] = await storeForUser(ann.id).hardToHear.addAsync('Het Journaal', 'a', 1, 2)
    loginAs(authMock, USER_B)

    await DELETE(jsonRequest('DELETE', { video: 'Het Journaal', id: line.id }))

    expect(await linesOf(ann)).toEqual([line])
  })

  it('DELETE without an id is a 400', async () => {
    expect((await DELETE(jsonRequest('DELETE', { video: 'Het Journaal' }))).status).toBe(400)
  })
})
