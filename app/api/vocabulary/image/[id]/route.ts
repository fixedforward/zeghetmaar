import { Readable } from 'stream'
import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@/auth'
import { isDriveId } from '@/app/lib/driveArticleStore'
import { getDriveMediaAsync } from '@/app/lib/driveListeningStore'
import { getVocabularyFolderId, isImageMimeType, movePictureToBinAsync, VOCABULARY_FOLDER_NOT_SET } from '@/app/lib/driveVocabularyStore'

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
