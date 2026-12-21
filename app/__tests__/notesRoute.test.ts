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

import { GET, POST, PUT, DELETE } from '../api/notes/route'

const request = (method: string, body: unknown) =>
  new NextRequest('http://localhost/api/notes', { method, body: JSON.stringify(body) })

describe('/api/notes', () => {
  useMemoryMongoStore(store)

  async function addNoteAsync() {
    authMock.mockResolvedValue({ user: { email: 'me@example.com' } })
    const [note] = await store.notes.addAsync('Grammatica', 'Om te + infinitief')
    return note
  }

  it('requires login', async () => {
    authMock.mockResolvedValue(null)

    expect((await GET()).status).toBe(401)
    expect((await POST(request('POST', { text: 'x' }))).status).toBe(401)
    expect((await PUT(request('PUT', { id: 'n1', text: 'x' }))).status).toBe(401)
    expect((await DELETE(request('DELETE', { id: 'n1' }))).status).toBe(401)
    expect(await store.notes.getAllAsync()).toEqual([])
  })

  it('GET returns the stored notes, and none when there are none yet', async () => {
    authMock.mockResolvedValue({ user: { email: 'me@example.com' } })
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
    expect(await store.notes.getAllAsync()).toEqual(notes)
  })

  it('POST rejects an empty note', async () => {
    await addNoteAsync()

    expect((await POST(request('POST', { title: 'Leeg', text: '  ' }))).status).toBe(400)
    expect(await store.notes.getAllAsync()).toHaveLength(1)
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
    expect(await store.notes.getAllAsync()).toEqual([])
  })

  it('PUT hides a note in Grammatica without changing updatedAt, and shows it again', async () => {
    const note = await addNoteAsync()

    const hidden = (await (await PUT(request('PUT', { id: note.id, hiddenInGrammar: true }))).json()).notes[0]
    expect(hidden).toMatchObject({ hiddenInGrammar: true, updatedAt: note.updatedAt })

    const shown = (await (await PUT(request('PUT', { id: note.id, hiddenInGrammar: false }))).json()).notes[0]
    expect(shown).toEqual(note)
  })

  it('PUT rejects a hiddenInGrammar that is not true or false', async () => {
    const note = await addNoteAsync()

    expect((await PUT(request('PUT', { id: note.id, hiddenInGrammar: 'ja' }))).status).toBe(400)
  })
})
