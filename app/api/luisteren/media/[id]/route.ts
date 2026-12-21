import { Readable } from 'stream'
import { NextRequest, NextResponse } from 'next/server'
import { requireUserAsync } from '@/app/lib/currentUser'
import { isDriveId, isInsideFolderAsync } from '@/app/lib/driveFolder'
import { getDriveMediaAsync, isMediaMimeType, moveVideoToBinAsync } from '@/app/lib/driveListeningStore'
import { requireUserFoldersAsync } from '@/app/lib/userFolders'

const FORWARDED_HEADERS = ['content-type', 'content-length', 'content-range']

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const current = await requireUserAsync()
  if (current.response) return current.response

  const { id } = await params
  if (!isDriveId(id)) return NextResponse.json({ error: 'Ongeldig bestand.' }, { status: 400 })

  const userFolders = await requireUserFoldersAsync(current.user)
  if ('response' in userFolders) return userFolders.response
  const { folders } = userFolders

  try {
    if (!(await isInsideFolderAsync(id, folders.listening))) {
      return NextResponse.json({ error: 'Bestand niet gevonden.' }, { status: 404 })
    }
    const media = await getDriveMediaAsync(id, req.headers.get('range'))
    if (!isMediaMimeType(media.headers['content-type'])) {
      media.stream.destroy()
      return NextResponse.json({ error: 'Geen audio- of videobestand.' }, { status: 415 })
    }

    const headers = new Headers({ 'Accept-Ranges': 'bytes' })
    for (const name of FORWARDED_HEADERS) {
      const value = media.headers[name]
      if (value) headers.set(name, value)
    }
    return new Response(Readable.toWeb(media.stream) as unknown as ReadableStream<Uint8Array>, { status: media.status, headers })
  } catch (err) {
    const status = (err as { response?: { status?: number } }).response?.status
    console.error('[/api/luisteren/media/[id]] Failed to stream file:', err)
    return NextResponse.json({ error: 'Kon bestand niet laden.' }, { status: status === 404 || status === 416 ? status : 500 })
  }
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const current = await requireUserAsync()
  if (current.response) return current.response

  const { id } = await params
  if (!isDriveId(id)) return NextResponse.json({ error: 'Ongeldig bestand.' }, { status: 400 })

  const userFolders = await requireUserFoldersAsync(current.user)
  if ('response' in userFolders) return userFolders.response
  const { folders } = userFolders

  try {
    if (!(await isInsideFolderAsync(id, folders.listening)) || !(await moveVideoToBinAsync(folders.bin, id))) {
      return NextResponse.json({ error: 'Bestand niet gevonden.' }, { status: 404 })
    }
    return NextResponse.json({ ok: true })
  } catch (err) {
    console.error('[/api/luisteren/media/[id]] Failed to delete file:', err)
    return NextResponse.json({ error: 'Kon het bestand niet verwijderen.' }, { status: 500 })
  }
}
