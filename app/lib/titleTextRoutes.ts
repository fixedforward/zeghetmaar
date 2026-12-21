import { NextRequest, NextResponse } from 'next/server'
import { requireUserAsync } from './currentUser'
import { readJsonBody } from './requestBody'
import type { ListStore, NoteUpdate, UserStore } from './store/types'
import type { Note } from '../types'

type Messages = { empty: string; load: string; add: string; update: string; delete: string }

const trimmed = (value: unknown) => typeof value === 'string' ? value.trim() : ''

// GET/POST { title?, text }/PUT { id, title?, text? }/DELETE { id } for a list of items with a title and a text
// (Notities, Grammatica); every answer holds the whole list under `listKey`. Login required, empty text refused.
export function titleTextRoutes(
  getStore: (store: UserStore) => ListStore<Note, NoteUpdate, [title: string, text: string]>,
  listKey: string,
  logTag: string,
  messages: Messages,
) {
  const runAsync = async (failMessage: string, action: () => Promise<Note[]>) => {
    try {
      return NextResponse.json({ [listKey]: await action() })
    } catch (err) {
      console.error(`[${logTag}] ${failMessage}`, err)
      return NextResponse.json({ error: failMessage }, { status: 500 })
    }
  }

  const readIdAsync = async (req: NextRequest) => {
    const body = await readJsonBody(req)
    return { body, id: typeof body.id === 'string' ? body.id : '' }
  }

  return {
    async GET() {
      const current = await requireUserAsync()
      if (current.response) return current.response
      return runAsync(messages.load, () => getStore(current.store).getAllAsync())
    },

    async POST(req: NextRequest) {
      const current = await requireUserAsync()
      if (current.response) return current.response
      const body = await readJsonBody(req)
      const text = trimmed(body.text)
      if (!text) return NextResponse.json({ error: messages.empty }, { status: 400 })
      return runAsync(messages.add, () => getStore(current.store).addAsync(trimmed(body.title), text))
    },

    async PUT(req: NextRequest) {
      const current = await requireUserAsync()
      if (current.response) return current.response
      const { body, id } = await readIdAsync(req)
      if (!id) return NextResponse.json({ error: 'id is required.' }, { status: 400 })

      const update: NoteUpdate = {}
      if ('title' in body) update.title = trimmed(body.title)
      if ('text' in body) {
        const text = trimmed(body.text)
        if (!text) return NextResponse.json({ error: messages.empty }, { status: 400 })
        update.text = text
      }
      return runAsync(messages.update, () => getStore(current.store).updateAsync(id, update))
    },

    async DELETE(req: NextRequest) {
      const current = await requireUserAsync()
      if (current.response) return current.response
      const { id } = await readIdAsync(req)
      if (!id) return NextResponse.json({ error: 'id is required.' }, { status: 400 })
      return runAsync(messages.delete, () => getStore(current.store).deleteAsync(id))
    },
  }
}
