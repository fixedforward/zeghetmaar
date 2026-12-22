import { NextResponse } from 'next/server'
import { config } from './config'
import { DRIVE_NOT_CONNECTED } from './driveBucket'
import { FOLDER_MIME, listDriveFolderFilesAsync } from './driveFolder'
import { getUserDriveClient } from './driveClient'
import { isInvalidGrantError } from './googleDriveAuth'
import { store } from './store'
import type { AppUser, UserDriveFolders } from './store/types'

export const USER_FOLDER_NAMES = { listening: 'Luisteren', vocabulary: 'Afbeeldingen', bin: 'Afvalbak' } as const

export const USERS_FOLDER_NOT_SET = 'De gebruikersmap is niet ingesteld (database.googleUsersFolder).'

export class DriveNotConnectedError extends Error {}

export class UsersFolderNotSetError extends Error {}

async function findFolderIdAsync(parentId: string, name: string): Promise<string | undefined> {
  const files = await listDriveFolderFilesAsync(parentId)
  return files.find(file => file.mimeType === FOLDER_MIME && file.name === name)?.id ?? undefined
}

// Requests at the same time (e.g. a page of pictures) share one lookup, or each would make the missing folders.
const lookupsInFlight = new Map<string, Promise<UserDriveFolders>>()

export async function ensureUserFoldersAsync(user: AppUser): Promise<UserDriveFolders> {
  const usersRoot = config.database.googleUsersFolder?.folderId
  if (!usersRoot) throw new UsersFolderNotSetError(USERS_FOLDER_NOT_SET)

  const saved = user.driveFolders?.usersRoot === usersRoot ? user.driveFolders : undefined
  if (saved?.root && saved.listening && saved.vocabulary && saved.bin) return saved

  const key = `${user.id}:${usersRoot}`
  const running = lookupsInFlight.get(key)
  if (running) return running
  const lookup = lookUpUserFoldersAsync(user, usersRoot, saved).finally(() => lookupsInFlight.delete(key))
  lookupsInFlight.set(key, lookup)
  return lookup
}

async function lookUpUserFoldersAsync(user: AppUser, usersRoot: string, saved: UserDriveFolders | undefined): Promise<UserDriveFolders> {
  let drive: ReturnType<typeof getUserDriveClient> | undefined
  const makeFolderAsync = async (parentId: string, name: string): Promise<string> => {
    if (!drive) {
      const bucket = await store.settings.getDriveBucketAsync()
      if (!bucket) throw new DriveNotConnectedError(DRIVE_NOT_CONNECTED)
      drive = getUserDriveClient(bucket.refreshToken)
    }
    const res = await drive.files.create({
      requestBody: { name, mimeType: FOLDER_MIME, parents: [parentId] },
      fields: 'id',
      supportsAllDrives: true,
    })
    return res.data.id as string
  }
  const ensureFolderAsync = async (parentId: string, name: string, knownId?: string): Promise<string> =>
    knownId ?? (await findFolderIdAsync(parentId, name)) ?? (await makeFolderAsync(parentId, name))

  const root = await ensureFolderAsync(usersRoot, user.email, saved?.root)
  const folders: UserDriveFolders = {
    usersRoot,
    root,
    listening: await ensureFolderAsync(root, USER_FOLDER_NAMES.listening, saved?.listening),
    vocabulary: await ensureFolderAsync(root, USER_FOLDER_NAMES.vocabulary, saved?.vocabulary),
    bin: await ensureFolderAsync(root, USER_FOLDER_NAMES.bin, saved?.bin),
  }
  await store.users.setDriveFoldersAsync(user.id, folders)
  return folders
}

export async function requireUserFoldersAsync(user: AppUser): Promise<{ folders: UserDriveFolders } | { response: NextResponse }> {
  try {
    return { folders: await ensureUserFoldersAsync(user) }
  } catch (err) {
    if (err instanceof DriveNotConnectedError || isInvalidGrantError(err)) {
      return { response: NextResponse.json({ error: DRIVE_NOT_CONNECTED }, { status: 503 }) }
    }
    if (err instanceof UsersFolderNotSetError) {
      return { response: NextResponse.json({ error: USERS_FOLDER_NOT_SET }, { status: 501 }) }
    }
    console.error('[userFolders] Failed to load the Drive folders:', err)
    return { response: NextResponse.json({ error: 'Kon je Drive-mappen niet laden.' }, { status: 500 }) }
  }
}
