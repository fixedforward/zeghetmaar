import { Readable } from 'stream'
import { config } from './config'
import { getDriveClient, getUserDriveClient } from './driveClient'
import { FOLDER_MIME, listDriveFolderFilesAsync, type DriveFile } from './driveArticleStore'
import { baseName } from './fileName'
import { readDriveTextFileAsync } from './driveQuizStore'
import { pictureExtension, type PictureMimeType } from './pictureUpload'
import type { VocabularyPicture, VocabularyTopic } from '../types'

// Pictures straight in the root folder, not in a topic folder.
export const LOOSE_PICTURES_TOPIC = 'Overig'

// Deleted pictures go to this folder in the root: the service account may move my files, but not trash them.
export const BIN_FOLDER_NAME = 'Afvalbak'

export const VOCABULARY_FOLDER_NOT_SET = 'De afbeeldingenmap is niet ingesteld (database.googleVocabularyFolder).'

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

type VocabularyFolder = { id: string; topic: string; files: DriveFile[] }

function isNamedFolder(f: DriveFile): f is NamedDriveFile {
  return f.mimeType === FOLDER_MIME && !!f.id && !!f.name
}

// Every topic folder sorted by name, then the root itself as Overig; the Afvalbak is skipped.
async function listVocabularyFoldersAsync(rootFolderId: string): Promise<VocabularyFolder[]> {
  const rootFiles = await listDriveFolderFilesAsync(rootFolderId)
  const subfolders = rootFiles.filter(isNamedFolder).filter(f => f.name !== BIN_FOLDER_NAME)
  subfolders.sort((a, b) => a.name.localeCompare(b.name, 'nl'))
  const topics = await Promise.all(subfolders.map(async f => ({ id: f.id, topic: f.name, files: await listDriveFolderFilesAsync(f.id) })))
  return [...topics, { id: rootFolderId, topic: LOOSE_PICTURES_TOPIC, files: rootFiles }]
}

// Topics without pictures are left out.
export async function getVocabularyTopicsAsync(rootFolderId: string): Promise<VocabularyTopic[]> {
  const folders = await listVocabularyFoldersAsync(rootFolderId)
  return folders.map(f => toVocabularyTopic(f.topic, f.files)).filter(t => t.pictures.length > 0)
}

async function getOrCreateBinFolderAsync(rootFolderId: string, rootFiles: DriveFile[]): Promise<string> {
  const existing = rootFiles.find(f => isNamedFolder(f) && f.name === BIN_FOLDER_NAME)
  if (existing?.id) return existing.id
  const res = await getDriveClient().files.create({
    requestBody: { name: BIN_FOLDER_NAME, mimeType: FOLDER_MIME, parents: [rootFolderId] },
    fields: 'id',
    supportsAllDrives: true,
  })
  return res.data.id!
}

type FoundPicture = { folders: VocabularyFolder[]; folder: VocabularyFolder; picture: VocabularyPicture }

// Null when the id isn't a picture in the vocabulary folder, so the routes can't touch other Drive files.
async function findPictureAsync(rootFolderId: string, pictureId: string): Promise<FoundPicture | null> {
  const folders = await listVocabularyFoldersAsync(rootFolderId)
  for (const folder of folders) {
    const picture = toVocabularyTopic(folder.topic, folder.files).pictures.find(p => p.id === pictureId)
    if (picture) return { folders, folder, picture }
  }
  return null
}

// Moves a picture and its .txt into the Afvalbak; false when it isn't a picture in the vocabulary folder.
export async function movePictureToBinAsync(rootFolderId: string, pictureId: string): Promise<boolean> {
  const found = await findPictureAsync(rootFolderId, pictureId)
  if (!found) return false

  const { folders, folder, picture } = found
  const rootFiles = folders.find(f => f.id === rootFolderId)!.files
  const binId = await getOrCreateBinFolderAsync(rootFolderId, rootFiles)
  const fileIds = [picture.id, picture.textFileId].filter((id): id is string => !!id)
  const drive = getDriveClient()
  await Promise.all(fileIds.map(fileId =>
    drive.files.update({ fileId, addParents: binId, removeParents: folder.id, fields: 'id', supportsAllDrives: true })
  ))
  return true
}

// Writes the picture's meaning into its .txt as me, making `<name>.txt` next to it when it has none yet.
// Returns the .txt's id, or null when the id isn't a picture in the vocabulary folder.
export async function saveVocabularyTextAsync(rootFolderId: string, refreshToken: string, pictureId: string, text: string): Promise<string | null> {
  const found = await findPictureAsync(rootFolderId, pictureId)
  if (!found) return null

  const { folder, picture } = found
  const drive = getUserDriveClient(refreshToken)
  const media = { mimeType: 'text/plain', body: text }
  if (picture.textFileId) {
    await drive.files.update({ fileId: picture.textFileId, media, fields: 'id', supportsAllDrives: true })
    return picture.textFileId
  }
  const res = await drive.files.create({
    requestBody: { name: `${baseName(picture.name)}.txt`, parents: [folder.id] },
    media,
    fields: 'id',
    supportsAllDrives: true,
  })
  return res.data.id!
}

// Null when the file isn't a .txt, so the route can't be used to read other Drive files.
export async function readVocabularyTextAsync(fileId: string): Promise<string | null> {
  const meta = await getDriveClient().files.get({ fileId, fields: 'name', supportsAllDrives: true })
  if (!isTextFileName(meta.data.name ?? '')) return null
  return (await readDriveTextFileAsync(fileId)).trim()
}

export class VocabularyNameTakenError extends Error {}

export type NewVocabularyPicture = { topic: string; name: string; mimeType: PictureMimeType; data: Buffer; text: string }

// Writes as me: the service account has no Drive storage, so it can't own new files. A new topic gets its own folder.
export async function addVocabularyPictureAsync(rootFolderId: string, refreshToken: string, picture: NewVocabularyPicture): Promise<void> {
  const sameName = (a: string, b: string) => a.toLocaleLowerCase('nl') === b.toLocaleLowerCase('nl')
  const folders = await listVocabularyFoldersAsync(rootFolderId)
  const folder = folders.find(f => sameName(f.topic, picture.topic))
  if (folder?.files.some(f => f.name && sameName(baseName(f.name), picture.name))) {
    throw new VocabularyNameTakenError(`Er staat al een bestand met de naam ${picture.name} in ${folder.topic}.`)
  }

  const drive = getUserDriveClient(refreshToken)
  const folderId = folder?.id ?? (await drive.files.create({
    requestBody: { name: picture.topic, mimeType: FOLDER_MIME, parents: [rootFolderId] },
    fields: 'id',
    supportsAllDrives: true,
  })).data.id!
  await drive.files.create({
    requestBody: { name: `${picture.name}${pictureExtension(picture.mimeType)}`, parents: [folderId] },
    media: { mimeType: picture.mimeType, body: Readable.from([picture.data]) },
    fields: 'id',
    supportsAllDrives: true,
  })
  await drive.files.create({
    requestBody: { name: `${picture.name}.txt`, parents: [folderId] },
    media: { mimeType: 'text/plain', body: picture.text },
    fields: 'id',
    supportsAllDrives: true,
  })
}
