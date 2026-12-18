import { config } from './config'
import { getDriveClient } from './driveClient'
import { FOLDER_MIME, listDriveFolderFilesAsync, type DriveFile } from './driveArticleStore'
import { baseName } from './fileName'
import { readDriveTextFileAsync } from './driveQuizStore'
import type { VocabularyPicture, VocabularyTopic } from '../types'

// Pictures straight in the root folder, not in a topic folder.
export const LOOSE_PICTURES_TOPIC = 'Overig'

type NamedDriveFile = DriveFile & { id: string; name: string }

export function getVocabularyFolderId(): string | undefined {
  return config.database.googleVocabularyFolder?.folderId || undefined
}

export function isImageMimeType(mimeType: string | null | undefined): boolean {
  return !!mimeType && mimeType.startsWith('image/')
}

export function isTextFileName(name: string): boolean {
  return /\.txt$/i.test(name)
}

// `keuken.jpg` gets its meaning from `keuken.txt` in the same folder.
export function toVocabularyTopic(topic: string, files: DriveFile[]): VocabularyTopic {
  const named = files.filter((f): f is NamedDriveFile => !!f.id && !!f.name)
  const textIds = new Map(named.filter(f => isTextFileName(f.name)).map(f => [baseName(f.name), f.id]))
  const pictures: VocabularyPicture[] = named
    .filter(f => isImageMimeType(f.mimeType))
    .map(f => ({ id: f.id, name: f.name, topic, textFileId: textIds.get(baseName(f.name)) ?? null }))
    .sort((a, b) => a.name.localeCompare(b.name, 'nl'))
  return { name: topic, pictures }
}

// One topic per subfolder of the root, sorted by name; topics without pictures are left out.
export async function getVocabularyTopicsAsync(rootFolderId: string): Promise<VocabularyTopic[]> {
  const rootFiles = await listDriveFolderFilesAsync(rootFolderId)
  const folders = rootFiles.filter((f): f is NamedDriveFile => f.mimeType === FOLDER_MIME && !!f.id && !!f.name)
  const topics = await Promise.all(folders.map(async f => toVocabularyTopic(f.name, await listDriveFolderFilesAsync(f.id))))
  topics.sort((a, b) => a.name.localeCompare(b.name, 'nl'))
  return [...topics, toVocabularyTopic(LOOSE_PICTURES_TOPIC, rootFiles)].filter(t => t.pictures.length > 0)
}

// Null when the file isn't a .txt, so the route can't be used to read other Drive files.
export async function readVocabularyTextAsync(fileId: string): Promise<string | null> {
  const meta = await getDriveClient().files.get({ fileId, fields: 'name', supportsAllDrives: true })
  if (!isTextFileName(meta.data.name ?? '')) return null
  return (await readDriveTextFileAsync(fileId)).trim()
}
