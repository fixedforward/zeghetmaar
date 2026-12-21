import { Readable } from 'stream'
import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@/auth'
import { isDriveId } from '@/app/lib/driveArticleStore'
import { getDriveMediaAsync } from '@/app/lib/driveListeningStore'
import {
  getVocabularyFolderId, isImageMimeType, movePictureToBinAsync, saveVocabularyTextAsync, VOCABULARY_FOLDER_NOT_SET,
} from '@/app/lib/driveVocabularyStore'
import { GOOGLE_LOGIN_AGAIN, isInvalidGrantError } from '@/app/lib/googleDriveAuth'
import { readJsonBody } from '@/app/lib/requestBody'
import { store } from '@/app/lib/store'

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await auth()
  if (!session) return NextResponse.json({ error: 'Login om feature te gebruiken.' }, { status: 401 })

  const { id } = await params
  if (!isDriveId(id)) return NextResponse.json({ error: 'Ongeldig bestand.' }, { status: 400 })

  try {
    const media = await getDriveMediaAsync(id, null)
    const contentType = media.headers['content-type']
    if (!isImageMimeType(contentType)) {
      media.stream.destroy()
      return NextResponse.json({ error: 'Geen afbeelding.' }, { status: 415 })
    }

    const headers = new Headers({ 'Content-Type': contentType!, 'Cache-Control': 'private, max-age=86400' })
    const length = media.headers['content-length']
    if (length) headers.set('Content-Length', length)
    return new Response(Readable.toWeb(media.stream) as unknown as ReadableStream<Uint8Array>, { status: 200, headers })
  } catch (err) {
    const status = (err as { response?: { status?: number } }).response?.status
    console.error('[/api/vocabulary/image/[id]] Failed to load picture:', err)
    return NextResponse.json({ error: 'Kon afbeelding niet laden.' }, { status: status === 404 ? 404 : 500 })
  }
}

// Moves the picture and its .txt to the Afvalbak folder in Drive.
export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await auth()
  if (!session) return NextResponse.json({ error: 'Login om feature te gebruiken.' }, { status: 401 })

  const { id } = await params
  if (!isDriveId(id)) return NextResponse.json({ error: 'Ongeldig bestand.' }, { status: 400 })

  const folderId = getVocabularyFolderId()
  if (!folderId) return NextResponse.json({ error: VOCABULARY_FOLDER_NOT_SET }, { status: 501 })

  try {
    if (!(await movePictureToBinAsync(folderId, id))) {
      return NextResponse.json({ error: 'Afbeelding niet gevonden in de afbeeldingenmap.' }, { status: 404 })
    }
    return NextResponse.json({ ok: true })
  } catch (err) {
    console.error('[/api/vocabulary/image/[id]] Failed to move picture to the Afvalbak:', err)
    return NextResponse.json({ error: 'Kon de afbeelding niet naar de Afvalbak verplaatsen.' }, { status: 500 })
  }
}

// Saves the picture's meaning `{ text }` in its .txt in Drive, as me; makes the .txt when it's missing.
export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await auth()
  const email = session?.user?.email
  if (!session || !email) return NextResponse.json({ error: 'Login om feature te gebruiken.' }, { status: 401 })

  const { id } = await params
  if (!isDriveId(id)) return NextResponse.json({ error: 'Ongeldig bestand.' }, { status: 400 })

  const folderId = getVocabularyFolderId()
  if (!folderId) return NextResponse.json({ error: VOCABULARY_FOLDER_NOT_SET }, { status: 501 })

  const body = await readJsonBody(req)
  const text = typeof body.text === 'string' ? body.text.trim() : ''
  if (!text) return NextResponse.json({ error: 'Schrijf de betekenis.' }, { status: 400 })

  const refreshToken = await store.settings.getGoogleRefreshTokenAsync(email)
  if (!refreshToken) return NextResponse.json({ error: GOOGLE_LOGIN_AGAIN }, { status: 403 })

  try {
    const textFileId = await saveVocabularyTextAsync(folderId, refreshToken, id, text)
    if (!textFileId) return NextResponse.json({ error: 'Afbeelding niet gevonden in de afbeeldingenmap.' }, { status: 404 })
    return NextResponse.json({ text, textFileId })
  } catch (err) {
    if (isInvalidGrantError(err)) return NextResponse.json({ error: GOOGLE_LOGIN_AGAIN }, { status: 403 })
    console.error('[/api/vocabulary/image/[id]] Failed to save the meaning:', err)
    return NextResponse.json({ error: 'Kon de uitleg niet opslaan in Drive.' }, { status: 500 })
  }
}
