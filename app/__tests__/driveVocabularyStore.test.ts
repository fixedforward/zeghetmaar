import { describe, it, expect, vi, beforeEach } from 'vitest'

const filesListMock = vi.fn()
const filesGetMock = vi.fn()

vi.mock('../lib/driveClient', () => ({
  getDriveClient: () => ({ files: { list: filesListMock, get: filesGetMock } }),
}))
vi.mock('../lib/store', () => ({ store: {} }))
vi.mock('../lib/config', () => ({ config: { database: { googleVocabularyFolder: { folderId: 'root' } } } }))

import { getVocabularyFolderId, getVocabularyTopicsAsync, readVocabularyTextAsync, toVocabularyTopic } from '../lib/driveVocabularyStore'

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
