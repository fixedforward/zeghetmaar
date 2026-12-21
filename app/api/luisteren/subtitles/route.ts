import { NextRequest, NextResponse } from 'next/server'
import { requireUserAsync } from '@/app/lib/currentUser'
import { DRIVE_NOT_CONNECTED } from '@/app/lib/driveBucket'
import { getDriveClient, getUserDriveClient } from '@/app/lib/driveClient'
import { isDriveId, isInsideFolderAsync, listDriveFolderFilesAsync } from '@/app/lib/driveFolder'
import { isPlayableFileName, subtitleFileName } from '@/app/lib/driveListeningStore'
import { isInvalidGrantError } from '@/app/lib/googleDriveAuth'
import { parseSrt } from '@/app/lib/srt'
import { store } from '@/app/lib/store'
import { requireUserFoldersAsync } from '@/app/lib/userFolders'

const MAX_SRT_BYTES = 1024 * 1024
const INVALID_SRT = { error: 'Geen geldig .srt-bestand.' }
const SRT_MIME = 'application/x-subrip'

// Saves an .srt as <video name>.srt next to the video; form fields file and videoId.
export async function POST(req: NextRequest) {
  const current = await requireUserAsync()
  if (current.response) return current.response

  const userFolders = await requireUserFoldersAsync(current.user)
  if ('response' in userFolders) return userFolders.response
  const { folders } = userFolders

  let form: FormData
  try {
    form = await req.formData()
  } catch {
    return NextResponse.json({ error: 'Ongeldig formulier.' }, { status: 400 })
  }

  const videoId = String(form.get('videoId') ?? '')
  if (!isDriveId(videoId)) return NextResponse.json({ error: 'Video niet gevonden.' }, { status: 404 })

  const file = form.get('file')
  if (!(file instanceof Blob) || !(file as File).name?.toLowerCase().endsWith('.srt') || file.size > MAX_SRT_BYTES) {
    return NextResponse.json(INVALID_SRT, { status: 400 })
  }
  const text = await file.text()
  if (parseSrt(text).length === 0) return NextResponse.json(INVALID_SRT, { status: 400 })

  const bucket = await store.settings.getDriveBucketAsync()
  if (!bucket) return NextResponse.json({ error: DRIVE_NOT_CONNECTED }, { status: 503 })

  try {
    if (!(await isInsideFolderAsync(videoId, folders.listening))) {
      return NextResponse.json({ error: 'Video niet gevonden.' }, { status: 404 })
    }
    const video = (await getDriveClient().files.get({ fileId: videoId, fields: 'name, parents', supportsAllDrives: true })).data
    const folderId = video.parents?.[0]
    if (!video.name || !isPlayableFileName(video.name) || !folderId) {
      return NextResponse.json({ error: 'Video niet gevonden.' }, { status: 404 })
    }

    const name = subtitleFileName(video.name)
    const existing = (await listDriveFolderFilesAsync(folderId)).find(f => f.id && f.name?.toLocaleLowerCase('nl') === name.toLocaleLowerCase('nl'))
    const drive = getUserDriveClient(bucket.refreshToken)
    const media = { mimeType: SRT_MIME, body: text }
    const saved = existing?.id
      ? await drive.files.update({ fileId: existing.id, media, fields: 'id', supportsAllDrives: true })
      : await drive.files.create({ requestBody: { name, parents: [folderId] }, media, fields: 'id', supportsAllDrives: true })
    return NextResponse.json({ subtitleFileId: saved.data.id })
  } catch (err) {
    if (isInvalidGrantError(err)) return NextResponse.json({ error: DRIVE_NOT_CONNECTED }, { status: 503 })
    console.error('[/api/luisteren/subtitles] Failed to save the subtitles:', err)
    return NextResponse.json({ error: 'Kon de ondertitels niet opslaan in Drive.' }, { status: 500 })
  }
}
