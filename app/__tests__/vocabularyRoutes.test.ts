// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { Readable } from 'stream'
import { NextRequest } from 'next/server'

const { authMock, filesListMock, filesGetMock, config } = vi.hoisted(() => ({
  authMock: vi.fn(),
  filesListMock: vi.fn(),
  filesGetMock: vi.fn(),
  config: { database: {} as { googleVocabularyFolder?: { folderId: string } } },
}))

vi.mock('@/auth', () => ({ auth: authMock }))
vi.mock('@/app/lib/config', () => ({ config }))
vi.mock('@/app/lib/store', () => ({ store: {} }))
vi.mock('@/app/lib/driveClient', () => ({
  getDriveClient: () => ({ files: { list: filesListMock, get: filesGetMock } }),
}))

import { GET as listTopics } from '../api/vocabulary/route'
import { GET as getImage } from '../api/vocabulary/image/[id]/route'
import { GET as getText } from '../api/vocabulary/text/[id]/route'

const withId = (handler: typeof getImage, id: string) =>
  handler(new NextRequest(`http://localhost/api/vocabulary/x/${id}`), { params: Promise.resolve({ id }) })

const VALID_ID = '1AbCdEfGhIjKlMnOpQrStUvWxYz012345'

beforeEach(() => {
  vi.resetAllMocks()
  authMock.mockResolvedValue({ user: { email: 'me@example.com' } })
  config.database = { googleVocabularyFolder: { folderId: 'root' } }
})

describe('GET /api/vocabulary', () => {
  it('requires login', async () => {
    authMock.mockResolvedValue(null)

    expect((await listTopics()).status).toBe(401)
    expect((await withId(getImage, VALID_ID)).status).toBe(401)
    expect((await withId(getText, VALID_ID)).status).toBe(401)
    expect(filesListMock).not.toHaveBeenCalled()
  })

  it('returns 501 when the folder is not configured', async () => {
    config.database = {}

    expect((await listTopics()).status).toBe(501)
  })

  it('returns the topics', async () => {
    filesListMock.mockImplementation(({ q }: { q: string }) => Promise.resolve({ data: { files: q.startsWith("'root'")
      ? [{ id: 'f1', name: 'Keuken', mimeType: 'application/vnd.google-apps.folder' }]
      : [{ id: 'p1', name: 'pan.jpg', mimeType: 'image/jpeg' }] } }))

    const res = await listTopics()

    expect(await res.json()).toEqual([{ name: 'Keuken', pictures: [{ id: 'p1', name: 'pan.jpg', topic: 'Keuken', textFileId: null }] }])
  })
})

describe('GET /api/vocabulary/image/[id]', () => {
  it('streams an image', async () => {
    filesGetMock.mockResolvedValue({ data: Readable.from(['img']), headers: { 'content-type': 'image/png' }, status: 200 })

    const res = await withId(getImage, VALID_ID)

    expect(res.status).toBe(200)
    expect(res.headers.get('Content-Type')).toBe('image/png')
  })

  it('refuses a file that is not an image', async () => {
    filesGetMock.mockResolvedValue({ data: Readable.from(['x']), headers: { 'content-type': 'video/mp4' }, status: 200 })

    expect((await withId(getImage, VALID_ID)).status).toBe(415)
  })

  it('refuses an id that is not a Drive id', async () => {
    expect((await withId(getImage, '../etc')).status).toBe(400)
  })
})

describe('GET /api/vocabulary/text/[id]', () => {
  it('returns the text of a .txt', async () => {
    filesGetMock.mockImplementation(({ fields, alt }: { fields?: string; alt?: string }) =>
      Promise.resolve({ data: alt === 'media' ? 'de pan' : fields === 'name' ? { name: 'pan.txt' } : { mimeType: 'text/plain' } }))

    const res = await withId(getText, VALID_ID)

    expect(await res.json()).toEqual({ text: 'de pan' })
  })

  it('refuses a file that is not a .txt', async () => {
    filesGetMock.mockResolvedValue({ data: { name: 'pan.jpg' } })

    expect((await withId(getText, VALID_ID)).status).toBe(415)
  })
})
