import { getDriveClient } from './driveClient'

export const FOLDER_MIME = 'application/vnd.google-apps.folder'

export type DriveFile = { id?: string | null; name?: string | null; mimeType?: string | null; createdTime?: string | null }

export function isDriveId(value: string): boolean {
  return /^[A-Za-z0-9_-]+$/.test(value)
}

const MAX_PARENT_LEVELS = 8

function isDriveNotFound(err: unknown): boolean {
  const e = err as { code?: number | string; response?: { status?: number } }
  return e.response?.status === 404 || e.code === 404
}

// Walks up the parents as the service account; a file Drive can't find counts as outside.
export async function isInsideFolderAsync(fileId: string, rootFolderId: string): Promise<boolean> {
  if (fileId === rootFolderId) return true
  const drive = getDriveClient()
  let current = fileId
  for (let level = 0; level < MAX_PARENT_LEVELS; level++) {
    let parents: string[] | null | undefined
    try {
      parents = (await drive.files.get({ fileId: current, fields: 'parents', supportsAllDrives: true })).data.parents
    } catch (err) {
      if (isDriveNotFound(err)) return false
      throw err
    }
    if (!parents || parents.length === 0) return false
    if (parents.includes(rootFolderId)) return true
    current = parents[0]
  }
  return false
}

export async function listDriveFolderFilesAsync(folderId: string): Promise<DriveFile[]> {
  const res = await getDriveClient().files.list({
    q: `'${folderId}' in parents and trashed = false`,
    fields: 'files(id, name, mimeType, createdTime)',
    pageSize: 1000,
    supportsAllDrives: true,
    includeItemsFromAllDrives: true,
    corpora: 'allDrives',
  })
  return res.data.files ?? []
}

const GOOGLE_NATIVE_MIME_PREFIX = 'application/vnd.google-apps.'

// A Google Doc is exported as plain text; any other file is downloaded as it is.
export async function readDriveTextFileAsync(fileId: string): Promise<string> {
  const drive = getDriveClient()
  const meta = await drive.files.get({ fileId, fields: 'mimeType', supportsAllDrives: true })
  const mimeType = meta.data.mimeType ?? ''

  const res = mimeType.startsWith(GOOGLE_NATIVE_MIME_PREFIX)
    ? await drive.files.export({ fileId, mimeType: 'text/plain' }, { responseType: 'text' })
    : await drive.files.get({ fileId, alt: 'media', supportsAllDrives: true }, { responseType: 'text' })

  return res.data as string
}

export async function getFolderUsageBytesAsync(_folderId: string, _skipFolderIds: string[]): Promise<number> {
  throw new Error('Not implemented')
}
