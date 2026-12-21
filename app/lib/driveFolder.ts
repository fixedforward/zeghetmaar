import { getDriveClient } from './driveClient'

export const FOLDER_MIME = 'application/vnd.google-apps.folder'

export type DriveFile = { id?: string | null; name?: string | null; mimeType?: string | null; createdTime?: string | null }

export function isDriveId(value: string): boolean {
  return /^[A-Za-z0-9_-]+$/.test(value)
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
