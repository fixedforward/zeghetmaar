import { describe, it, expect, vi, beforeEach } from 'vitest'

const filesListMock = vi.fn()
const filesGetMock = vi.fn()
const filesUpdateMock = vi.fn()
const filesCreateMock = vi.fn()
const userFilesCreateMock = vi.fn()
const userFilesUpdateMock = vi.fn()
const getUserDriveClientMock = vi.fn()

vi.mock('../lib/driveClient', () => ({
  getDriveClient: () => ({ files: { list: filesListMock, get: filesGetMock, update: filesUpdateMock, create: filesCreateMock } }),
  getUserDriveClient: (refreshToken: string) => {
    getUserDriveClientMock(refreshToken)
    return { files: { create: userFilesCreateMock, update: userFilesUpdateMock } }
  },
}))
vi.mock('../lib/store', () => ({ store: {} }))
vi.mock('../lib/config', () => ({ config: { database: { googleVocabularyFolder: { folderId: 'root' } } } }))

import {
  addVocabularyPictureAsync, getVocabularyFolderId, getVocabularyTopicsAsync, movePictureToBinAsync, readVocabularyTextAsync, saveVocabularyTextAsync,
  toVocabularyTopic, VocabularyNameTakenError,
} from '../lib/driveVocabularyStore'

const FOLDER = 'application/vnd.google-apps.folder'
const file = (id: string, name: string, mimeType = 'image/jpeg') => ({ id, name, mimeType })

function mockFolders(folders: Record<string, ReturnType<typeof file>[]>) {
  filesListMock.mockImplementation(({ q }: { q: string }) => {
    const folderId = q.match(/^'([^']+)'/)![1]
    return Promise.resolve({ data: { files: folders[folderId] ?? [] } })
  })
}

beforeEach(() => {
  vi.resetAllMocks()
})

describe('toVocabularyTopic', () => {
  it('pairs each picture with the .txt of the same name, sorted by name', () => {
    const topic = toVocabularyTopic('Keuken', [
      file('p2', 'vaatwasser.png', 'image/png'),
      file('t1', 'aanrecht.txt', 'text/plain'),
      file('p1', 'aanrecht.jpg'),
      file('x', 'notities.docx', 'application/msword'),
    ])

    expect(topic).toEqual({
      name: 'Keuken',
      pictures: [
        { id: 'p1', name: 'aanrecht.jpg', topic: 'Keuken', textFileId: 't1' },
        { id: 'p2', name: 'vaatwasser.png', topic: 'Keuken', textFileId: null },
      ],
    })
  })
})

describe('getVocabularyTopicsAsync', () => {
  it('makes a topic of every subfolder with pictures, plus Overig for loose pictures', async () => {
    mockFolders({
      root: [file('f2', 'Stad', FOLDER), file('f1', 'Keuken', FOLDER), file('f3', 'Leeg', FOLDER), file('p9', 'los.jpg')],
      f1: [file('p1', 'pan.jpg')],
      f2: [file('p2', 'tram.jpg')],
      f3: [file('t3', 'alleen tekst.txt', 'text/plain')],
    })

    const topics = await getVocabularyTopicsAsync('root')

    expect(topics.map(t => t.name)).toEqual(['Keuken', 'Stad', 'Overig'])
    expect(topics[2].pictures[0]).toEqual({ id: 'p9', name: 'los.jpg', topic: 'Overig', textFileId: null })
  })

  it('skips the Afvalbak folder', async () => {
    mockFolders({
      root: [file('f1', 'Keuken', FOLDER), file('bin', 'Afvalbak', FOLDER)],
      f1: [file('p1', 'pan.jpg')],
      bin: [file('p0', 'weg.jpg')],
    })

    const topics = await getVocabularyTopicsAsync('root')

    expect(topics.map(t => t.name)).toEqual(['Keuken'])
    expect(filesListMock).not.toHaveBeenCalledWith(expect.objectContaining({ q: expect.stringContaining("'bin'") }))
  })

  it('reads the folder id from the config', () => {
    expect(getVocabularyFolderId()).toBe('root')
  })
})

describe('readVocabularyTextAsync', () => {
  it('reads a .txt and trims it', async () => {
    filesGetMock.mockImplementation(({ fields, alt }: { fields?: string; alt?: string }) =>
      Promise.resolve({ data: alt === 'media' ? '\nde pan – the pan\n' : fields === 'name' ? { name: 'pan.txt' } : { mimeType: 'text/plain' } })
    )

    expect(await readVocabularyTextAsync('t1')).toBe('de pan – the pan')
  })

  it('refuses a file that is not a .txt', async () => {
    filesGetMock.mockResolvedValue({ data: { name: 'geheim.docx' } })

    expect(await readVocabularyTextAsync('d1')).toBeNull()
    expect(filesGetMock).toHaveBeenCalledOnce()
  })
})

describe('movePictureToBinAsync', () => {
  it('moves the picture and its .txt from its topic folder into the Afvalbak', async () => {
    mockFolders({
      root: [file('f1', 'Keuken', FOLDER), file('bin', 'Afvalbak', FOLDER)],
      f1: [file('p1', 'pan.jpg'), file('t1', 'pan.txt', 'text/plain'), file('p2', 'kom.jpg')],
    })

    expect(await movePictureToBinAsync('root', 'p1')).toBe(true)

    expect(filesCreateMock).not.toHaveBeenCalled()
    expect(filesUpdateMock).toHaveBeenCalledTimes(2)
    expect(filesUpdateMock).toHaveBeenCalledWith(expect.objectContaining({ fileId: 'p1', addParents: 'bin', removeParents: 'f1' }))
    expect(filesUpdateMock).toHaveBeenCalledWith(expect.objectContaining({ fileId: 't1', addParents: 'bin', removeParents: 'f1' }))
  })

  it('makes the Afvalbak in the root first when it is missing', async () => {
    mockFolders({ root: [file('p9', 'los.jpg')] })
    filesCreateMock.mockResolvedValue({ data: { id: 'newBin' } })

    expect(await movePictureToBinAsync('root', 'p9')).toBe(true)

    expect(filesCreateMock).toHaveBeenCalledWith(expect.objectContaining({
      requestBody: { name: 'Afvalbak', mimeType: FOLDER, parents: ['root'] },
    }))
    expect(filesUpdateMock).toHaveBeenCalledOnce()
    expect(filesUpdateMock).toHaveBeenCalledWith(expect.objectContaining({ fileId: 'p9', addParents: 'newBin', removeParents: 'root' }))
  })

  it('moves nothing when the id is not a picture in the folder', async () => {
    mockFolders({
      root: [file('f1', 'Keuken', FOLDER), file('bin', 'Afvalbak', FOLDER)],
      f1: [file('t1', 'pan.txt', 'text/plain')],
      bin: [file('p0', 'weg.jpg')],
    })

    expect(await movePictureToBinAsync('root', 't1')).toBe(false)
    expect(await movePictureToBinAsync('root', 'p0')).toBe(false)
    expect(await movePictureToBinAsync('root', 'elders')).toBe(false)

    expect(filesUpdateMock).not.toHaveBeenCalled()
    expect(filesCreateMock).not.toHaveBeenCalled()
  })
})

describe('addVocabularyPictureAsync', () => {
  const picture = { topic: 'keuken', name: 'kom', mimeType: 'image/jpeg' as const, data: Buffer.from('jpg'), text: 'de kom – the bowl' }
  const created = () => userFilesCreateMock.mock.calls.map(([args]) => args.requestBody)

  it('writes the picture and its .txt into the topic folder, as me', async () => {
    mockFolders({ root: [file('f1', 'Keuken', FOLDER)], f1: [file('p1', 'pan.jpg')] })
    userFilesCreateMock.mockResolvedValue({ data: { id: 'new' } })

    await addVocabularyPictureAsync('root', 'refresh-1', picture)

    expect(getUserDriveClientMock).toHaveBeenCalledWith('refresh-1')
    expect(created()).toEqual([{ name: 'kom.jpg', parents: ['f1'] }, { name: 'kom.txt', parents: ['f1'] }])
    expect(userFilesCreateMock.mock.calls[1][0].media).toEqual({ mimeType: 'text/plain', body: 'de kom – the bowl' })
    expect(filesCreateMock).not.toHaveBeenCalled()
  })

  it('makes a folder for a new topic first, and puts Overig in the root', async () => {
    mockFolders({ root: [] })
    userFilesCreateMock.mockImplementation(({ requestBody }) => Promise.resolve({ data: { id: requestBody.mimeType === FOLDER ? 'tuin' : 'x' } }))

    await addVocabularyPictureAsync('root', 'r', { ...picture, topic: 'Tuin' })
    expect(created()[0]).toEqual({ name: 'Tuin', mimeType: FOLDER, parents: ['root'] })
    expect(created()[1]).toEqual({ name: 'kom.jpg', parents: ['tuin'] })

    userFilesCreateMock.mockClear()
    await addVocabularyPictureAsync('root', 'r', { ...picture, topic: 'overig' })
    expect(created()).toEqual([{ name: 'kom.jpg', parents: ['root'] }, { name: 'kom.txt', parents: ['root'] }])
  })

  it('refuses a name that is already used in that topic', async () => {
    mockFolders({ root: [file('f1', 'Keuken', FOLDER)], f1: [file('t1', 'Kom.txt', 'text/plain')] })

    await expect(addVocabularyPictureAsync('root', 'r', picture)).rejects.toBeInstanceOf(VocabularyNameTakenError)
    expect(userFilesCreateMock).not.toHaveBeenCalled()
  })
})

describe('saveVocabularyTextAsync', () => {
  beforeEach(() => {
    mockFolders({
      root: [file('f1', 'Keuken', FOLDER), file('bin', 'Afvalbak', FOLDER)],
      f1: [file('p1', 'pan.jpg'), file('t1', 'pan.txt', 'text/plain'), file('p2', 'kom.jpg')],
      bin: [file('p0', 'weg.jpg')],
    })
  })

  it('overwrites the existing .txt, as me', async () => {
    userFilesUpdateMock.mockResolvedValue({ data: { id: 't1' } })

    expect(await saveVocabularyTextAsync('root', 'refresh-1', 'p1', 'de koekenpan')).toBe('t1')

    expect(getUserDriveClientMock).toHaveBeenCalledWith('refresh-1')
    expect(userFilesUpdateMock).toHaveBeenCalledWith(expect.objectContaining({ fileId: 't1', media: { mimeType: 'text/plain', body: 'de koekenpan' } }))
    expect(userFilesCreateMock).not.toHaveBeenCalled()
  })

  it('makes <name>.txt next to a picture that has none', async () => {
    userFilesCreateMock.mockResolvedValue({ data: { id: 'tNew' } })

    expect(await saveVocabularyTextAsync('root', 'r', 'p2', 'de kom')).toBe('tNew')

    expect(userFilesCreateMock).toHaveBeenCalledWith(expect.objectContaining({
      requestBody: { name: 'kom.txt', parents: ['f1'] },
      media: { mimeType: 'text/plain', body: 'de kom' },
    }))
    expect(userFilesUpdateMock).not.toHaveBeenCalled()
  })

  it('writes nothing for a file that is not a picture in the folder', async () => {
    expect(await saveVocabularyTextAsync('root', 'r', 't1', 'x')).toBeNull()
    expect(await saveVocabularyTextAsync('root', 'r', 'p0', 'x')).toBeNull()

    expect(userFilesUpdateMock).not.toHaveBeenCalled()
    expect(userFilesCreateMock).not.toHaveBeenCalled()
  })
})
