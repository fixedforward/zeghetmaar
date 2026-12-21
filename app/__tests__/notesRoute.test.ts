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

import { GET, POST, PUT, DELETE } from '../api/notes/route'

const request = (method: string, body: unknown) =>
  new NextRequest('http://localhost/api/notes', { method, body: JSON.stringify(body) })

describe('/api/notes', () => {
  useMemoryMongoStore(store, storeForUser)

  let ann: AppUser
  let bob: AppUser

  beforeEach(async () => {
    ann = await addTestUserAsync(store, USER_A)
    bob = await addTestUserAsync(store, USER_B)
    loginAs(authMock, USER_A)
  })

  async function addNoteAsync() {
    const [note] = await storeForUser(ann.id).notes.addAsync('Grammatica', 'Om te + infinitief')
    return note
  }

  it('requires login', async () => {
    loginAs(authMock, null)

    expect((await GET()).status).toBe(401)
    expect((await POST(request('POST', { text: 'x' }))).status).toBe(401)
    expect((await PUT(request('PUT', { id: 'n1', text: 'x' }))).status).toBe(401)
    expect((await DELETE(request('DELETE', { id: 'n1' }))).status).toBe(401)
    expect(await storeForUser(ann.id).notes.getAllAsync()).toEqual([])
  })

  it('answers 403 for a logged-in email that is not a user', async () => {
    loginAs(authMock, 'stranger@example.com')

    expect((await GET()).status).toBe(403)
    expect((await POST(request('POST', { text: 'x' }))).status).toBe(403)
    expect((await PUT(request('PUT', { id: 'n1', text: 'x' }))).status).toBe(403)
    expect((await DELETE(request('DELETE', { id: 'n1' }))).status).toBe(403)
  })

  it('does not show a note to another user, and another user cannot change or delete it', async () => {
    const note = await addNoteAsync()
    loginAs(authMock, USER_B)

    expect(await (await GET()).json()).toEqual({ notes: [] })
    await PUT(request('PUT', { id: note.id, text: 'gehackt' }))
    await DELETE(request('DELETE', { id: note.id }))
    await POST(request('POST', { text: 'van Bob' }))

    expect(await storeForUser(ann.id).notes.getAllAsync()).toEqual([note])
    expect((await storeForUser(bob.id).notes.getAllAsync()).map(n => n.text)).toEqual(['van Bob'])
  })

  it('GET returns the stored notes, and none when there are none yet', async () => {
    expect(await (await GET()).json()).toEqual({ notes: [] })

    const note = await addNoteAsync()
    expect(await (await GET()).json()).toEqual({ notes: [note] })
  })

  it('POST adds the trimmed note first', async () => {
    const note = await addNoteAsync()

    const { notes } = await (await POST(request('POST', { title: ' Werkwoorden ', text: ' liggen/leggen\n ' }))).json()

    expect(notes).toHaveLength(2)
    expect(notes[0]).toMatchObject({ title: 'Werkwoorden', text: 'liggen/leggen' })
    expect(notes[0].createdAt).toBe(notes[0].updatedAt)
    expect(notes[1]).toEqual(note)
    expect(await storeForUser(ann.id).notes.getAllAsync()).toEqual(notes)
  })

  it('POST rejects an empty note', async () => {
    await addNoteAsync()

    expect((await POST(request('POST', { title: 'Leeg', text: '  ' }))).status).toBe(400)
    expect(await storeForUser(ann.id).notes.getAllAsync()).toHaveLength(1)
  })

  it('PUT changes the text and sets updatedAt', async () => {
    const note = await addNoteAsync()
    await new Promise(resolve => setTimeout(resolve, 5))

    const { notes } = await (await PUT(request('PUT', { id: note.id, text: 'Om te + infinitief, bijv. om te leren' }))).json()

    expect(notes[0]).toMatchObject({ title: 'Grammatica', text: 'Om te + infinitief, bijv. om te leren', createdAt: note.createdAt })
    expect(notes[0].updatedAt).not.toBe(note.updatedAt)
  })

  it('PUT rejects empty text and changes nothing for an unknown id', async () => {
    const note = await addNoteAsync()

    expect((await PUT(request('PUT', { id: note.id, text: ' ' }))).status).toBe(400)
    expect(await (await PUT(request('PUT', { id: 'nope', title: 'x' }))).json()).toEqual({ notes: [note] })
  })

  it('DELETE removes the note', async () => {
    const note = await addNoteAsync()

    const { notes } = await (await DELETE(request('DELETE', { id: note.id }))).json()

    expect(notes).toEqual([])
    expect(await storeForUser(ann.id).notes.getAllAsync()).toEqual([])
  })
})
