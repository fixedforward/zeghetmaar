import { NextRequest, NextResponse } from 'next/server'
import { requireUserAsync } from '@/app/lib/currentUser'
import { DRIVE_NOT_CONNECTED, requestOrigin } from '@/app/lib/driveBucket'
import { getUserDriveClient } from '@/app/lib/driveClient'
import { FOLDER_MIME, isDriveId, isInsideFolderAsync, listDriveFolderFilesAsync } from '@/app/lib/driveFolder'
import { isMediaMimeType, isPlayableFileName } from '@/app/lib/driveListeningStore'
import { startResumableUploadAsync } from '@/app/lib/driveUpload'
import { isInvalidGrantError } from '@/app/lib/googleDriveAuth'
import { isValidPictureName } from '@/app/lib/pictureUpload'
import { readJsonBody } from '@/app/lib/requestBody'
import { storageFullResponseAsync } from '@/app/lib/storageQuota'
import { store } from '@/app/lib/store'
import { requireUserFoldersAsync } from '@/app/lib/userFolders'

const NOT_FOUND = { error: 'Map niet gevonden.' }

async function findOrCreateSubfolderAsync(parentId: string, refreshToken: string, name: string): Promise<string> {
  const existing = (await listDriveFolderFilesAsync(parentId)).find(
    f => f.id && f.mimeType === FOLDER_MIME && f.name?.toLocaleLowerCase('nl') === name.toLocaleLowerCase('nl'),
  )
  if (existing?.id) return existing.id
  const created = await getUserDriveClient(refreshToken).files.create({
    requestBody: { name, mimeType: FOLDER_MIME, parents: [parentId] },
    fields: 'id',
    supportsAllDrives: true,
  })
  return created.data.id!
}

// Starts a resumable Drive upload; the browser then sends the file itself to the returned url.
export async function POST(req: NextRequest) {
  const current = await requireUserAsync()
  if (current.response) return current.response

  const body = await readJsonBody(req)
  const { name, size, mimeType, folderId, newFolderName } = body
  if (typeof name !== 'string' || typeof mimeType !== 'string' || typeof size !== 'number' || !(size > 0)) {
    return NextResponse.json({ error: 'Ongeldig bestand.' }, { status: 400 })
  }
  if (!isPlayableFileName(name) || !isMediaMimeType(mimeType)) {
    return NextResponse.json({ error: 'Alleen .mp3- of .mp4-bestanden.' }, { status: 415 })
  }

  const userFolders = await requireUserFoldersAsync(current.user)
  if ('response' in userFolders) return userFolders.response
  const { folders } = userFolders

  const bucket = await store.settings.getDriveBucketAsync()
  if (!bucket) return NextResponse.json({ error: DRIVE_NOT_CONNECTED }, { status: 503 })

  const folderName = typeof newFolderName === 'string' ? newFolderName.trim() : null
  if (folderName !== null && !isValidPictureName(folderName)) {
    return NextResponse.json({ error: 'Geef een mapnaam met alleen letters, cijfers, spaties, - of _.' }, { status: 400 })
  }

  try {
    if (typeof folderId === 'string' && folderName === null) {
      if (!isDriveId(folderId) || !(await isInsideFolderAsync(folderId, folders.listening))) {
        return NextResponse.json(NOT_FOUND, { status: 404 })
      }
    }

    const full = await storageFullResponseAsync(current.user, folders, size)
    if (full) return full

    const parentId = folderName !== null
      ? await findOrCreateSubfolderAsync(folders.listening, bucket.refreshToken, folderName)
      : typeof folderId === 'string' ? folderId : folders.listening
    const uploadUrl = await startResumableUploadAsync(bucket.refreshToken, { name, mimeType, size, parentId, origin: requestOrigin(req) })
    return NextResponse.json({ uploadUrl, folderId: parentId })
  } catch (err) {
    if (isInvalidGrantError(err)) return NextResponse.json({ error: DRIVE_NOT_CONNECTED }, { status: 503 })
    console.error('[/api/luisteren/upload] Failed to start the upload:', err)
    return NextResponse.json({ error: 'Kon het uploaden niet starten.' }, { status: 500 })
  }
}
