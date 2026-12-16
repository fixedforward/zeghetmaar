import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@/auth'
import {
  addListeningLinkAsync,
  deleteListeningLinkAsync,
  getListeningLinksAsync,
  updateListeningLinkAsync,
  type ListeningLinkUpdate,
} from '@/app/lib/driveStore'
import { isListeningPhrase } from '@/app/lib/storedData'
import { isYouTubeUrl } from '@/app/lib/youtube'
import { readJsonBody } from '@/app/lib/requestBody'

const UNAUTHORIZED = { error: 'Login om feature te gebruiken.' }

export async function GET() {
  const session = await auth()
  if (!session) return NextResponse.json(UNAUTHORIZED, { status: 401 })

  try {
    return NextResponse.json({ links: await getListeningLinksAsync() })
  } catch (err) {
    console.error('[/api/luisteren] Failed to read links:', err)
    return NextResponse.json({ error: 'Kon links niet laden.' }, { status: 500 })
  }
}

export async function POST(req: NextRequest) {
  const session = await auth()
  if (!session) return NextResponse.json(UNAUTHORIZED, { status: 401 })

  const body = await readJsonBody(req)
  const url = typeof body.url === 'string' ? body.url.trim() : ''
  const title = typeof body.title === 'string' ? body.title.trim() : ''
  if (!isYouTubeUrl(url)) return NextResponse.json({ error: 'Geef een geldige YouTube-link op.' }, { status: 400 })

  try {
    return NextResponse.json({ links: await addListeningLinkAsync(title, url) })
  } catch (err) {
    console.error('[/api/luisteren] Failed to add link:', err)
    return NextResponse.json({ error: 'Kon link niet opslaan.' }, { status: 500 })
  }
}

export async function PUT(req: NextRequest) {
  const session = await auth()
  if (!session) return NextResponse.json(UNAUTHORIZED, { status: 401 })

  const body = await readJsonBody(req)
  const id = typeof body.id === 'string' ? body.id : ''
  if (!id) return NextResponse.json({ error: 'id is required.' }, { status: 400 })

  const update: ListeningLinkUpdate = {}
  if ('positionSeconds' in body) {
    const positionSeconds = body.positionSeconds
    if (positionSeconds !== null && !(Number.isInteger(positionSeconds) && (positionSeconds as number) >= 0)) {
      return NextResponse.json({ error: 'positionSeconds must be a non-negative integer or null.' }, { status: 400 })
    }
    update.positionSeconds = positionSeconds as number | null
  }
  if ('phrases' in body) {
    if (!Array.isArray(body.phrases) || !body.phrases.every(p => isListeningPhrase(p) && p.text.trim())) {
      return NextResponse.json({ error: 'phrases must be a list of { id, text, imported }.' }, { status: 400 })
    }
    update.phrases = body.phrases
  }

  try {
    return NextResponse.json({ links: await updateListeningLinkAsync(id, update) })
  } catch (err) {
    console.error('[/api/luisteren] Failed to update link:', err)
    return NextResponse.json({ error: 'Kon link niet bijwerken.' }, { status: 500 })
  }
}

export async function DELETE(req: NextRequest) {
  const session = await auth()
  if (!session) return NextResponse.json(UNAUTHORIZED, { status: 401 })

  const body = await readJsonBody(req)
  const id = typeof body.id === 'string' ? body.id : ''
  if (!id) return NextResponse.json({ error: 'id is required.' }, { status: 400 })

  try {
    return NextResponse.json({ links: await deleteListeningLinkAsync(id) })
  } catch (err) {
    console.error('[/api/luisteren] Failed to delete link:', err)
    return NextResponse.json({ error: 'Kon link niet verwijderen.' }, { status: 500 })
  }
}
