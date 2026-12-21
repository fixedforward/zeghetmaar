import { Readable } from 'stream'
import { NextRequest, NextResponse } from 'next/server'
import { requireUserAsync } from '@/app/lib/currentUser'
import { DRIVE_NOT_CONNECTED } from '@/app/lib/driveBucket'
import { isDriveId, isInsideFolderAsync } from '@/app/lib/driveFolder'
import { getDriveMediaAsync } from '@/app/lib/driveListeningStore'
import {
  isImageMimeType, movePictureToBinAsync, saveVocabularyTextAsync,
} from '@/app/lib/driveVocabularyStore'
import { isInvalidGrantError } from '@/app/lib/googleDriveAuth'
import { readJsonBody } from '@/app/lib/requestBody'
import { store } from '@/app/lib/store'
import { requireUserFoldersAsync } from '@/app/lib/userFolders'

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const current = await requireUserAsync()
  if (current.response) return current.response

  const { id } = await params
  if (!isDriveId(id)) return NextResponse.json({ error: 'Ongeldig bestand.' }, { status: 400 })

  const userFolders = await requireUserFoldersAsync(current.user)
  if ('response' in userFolders) return userFolders.response
  const { folders } = userFolders

  try {
    if (!(await isInsideFolderAsync(id, folders.vocabulary))) {
      return NextResponse.json({ error: 'Afbeelding niet gevonden in de afbeeldingenmap.' }, { status: 404 })
    }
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
  const current = await requireUserAsync()
  if (current.response) return current.response

  const { id } = await params
  if (!isDriveId(id)) return NextResponse.json({ error: 'Ongeldig bestand.' }, { status: 400 })

  const userFolders = await requireUserFoldersAsync(current.user)
  if ('response' in userFolders) return userFolders.response
  const { folders } = userFolders

  try {
    if (!(await movePictureToBinAsync(folders.vocabulary, folders.bin, id))) {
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
  const current = await requireUserAsync()
  if (current.response) return current.response

  const { id } = await params
  if (!isDriveId(id)) return NextResponse.json({ error: 'Ongeldig bestand.' }, { status: 400 })

  const userFolders = await requireUserFoldersAsync(current.user)
  if ('response' in userFolders) return userFolders.response
  const { folders } = userFolders

  const body = await readJsonBody(req)
  const text = typeof body.text === 'string' ? body.text.trim() : ''
  if (!text) return NextResponse.json({ error: 'Schrijf de betekenis.' }, { status: 400 })

  const bucket = await store.settings.getDriveBucketAsync()
  if (!bucket) return NextResponse.json({ error: DRIVE_NOT_CONNECTED }, { status: 503 })

  try {
    const textFileId = await saveVocabularyTextAsync(folders.vocabulary, bucket.refreshToken, id, text)
    if (!textFileId) return NextResponse.json({ error: 'Afbeelding niet gevonden in de afbeeldingenmap.' }, { status: 404 })
    return NextResponse.json({ text, textFileId })
  } catch (err) {
    if (isInvalidGrantError(err)) return NextResponse.json({ error: DRIVE_NOT_CONNECTED }, { status: 503 })
    console.error('[/api/vocabulary/image/[id]] Failed to save the meaning:', err)
    return NextResponse.json({ error: 'Kon de uitleg niet opslaan in Drive.' }, { status: 500 })
  }
}
