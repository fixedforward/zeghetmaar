// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { Readable } from 'stream'
import { NextRequest, NextResponse } from 'next/server'
import { TEST_USER, loggedInAs, loggedOut, noAccess } from './helpers/currentUserMock'

const { requireUserMock, requireFoldersMock, isInsideMock, filesListMock, filesGetMock } = vi.hoisted(() => ({
  requireUserMock: vi.fn(),
  requireFoldersMock: vi.fn(),
  isInsideMock: vi.fn(),
  filesListMock: vi.fn(),
  filesGetMock: vi.fn(),
}))

vi.mock('@/app/lib/currentUser', () => ({ requireUserAsync: requireUserMock }))
vi.mock('@/app/lib/userFolders', async importOriginal => ({
  ...(await importOriginal<typeof import('@/app/lib/userFolders')>()),
  requireUserFoldersAsync: requireFoldersMock,
}))
vi.mock('@/app/lib/driveFolder', async importOriginal => ({
  ...(await importOriginal<typeof import('@/app/lib/driveFolder')>()),
  isInsideFolderAsync: isInsideMock,
}))
vi.mock('@/app/lib/config', () => ({ config: { database: {} } }))
vi.mock('@/app/lib/store', () => ({ store: {} }))
vi.mock('@/app/lib/driveClient', () => ({
  getDriveClient: () => ({ files: { list: filesListMock, get: filesGetMock } }),
}))

import { GET as getMedia } from '../api/luisteren/media/[id]/route'
import { GET as getLesson } from '../api/luisteren/lessons/[folderId]/route'
import { GET as getTree } from '../api/luisteren/tree/route'

const FOLDERS = { root: 'root-a', listening: 'listen-a', vocabulary: 'vocab-a', bin: 'bin-a' }

const notConnected = () => ({ response: NextResponse.json({ error: 'Drive is niet gekoppeld. Vraag de beheerder om Drive te koppelen.' }, { status: 503 }) })

const mockUserFolders = () => {
  requireUserMock.mockImplementation(async () => loggedInAs())
  requireFoldersMock.mockResolvedValue({ folders: FOLDERS })
  isInsideMock.mockResolvedValue(true)
}

const mediaRequest = (id: string, range?: string) =>
  getMedia(
    new NextRequest(`http://localhost/api/luisteren/media/${id}`, { headers: range ? { range } : {} }),
    { params: Promise.resolve({ id }) },
  )

const lessonRequest = (folderId: string, fileId?: string) =>
  getLesson(
    new NextRequest(`http://localhost/api/luisteren/lessons/${folderId}${fileId ? `?file=${fileId}` : ''}`),
    { params: Promise.resolve({ folderId }) },
  )

describe('GET /api/luisteren/media/[id]', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    mockUserFolders()
  })

  it('requires login', async () => {
    requireUserMock.mockImplementation(async () => loggedOut())

    const res = await mediaRequest('v1')

    expect(res.status).toBe(401)
    expect(filesGetMock).not.toHaveBeenCalled()
  })

  it('answers 403 for a user without access', async () => {
    requireUserMock.mockImplementation(async () => noAccess())

    const res = await mediaRequest('v1')

    expect(res.status).toBe(403)
    expect(filesGetMock).not.toHaveBeenCalled()
  })

  it('rejects an invalid file id', async () => {
    const res = await mediaRequest('bad id!')

    expect(res.status).toBe(400)
  })

  it('only streams a file inside the Luisteren folder of the logged-in user', async () => {
    filesGetMock.mockResolvedValue({ status: 200, headers: { 'content-type': 'video/mp4' }, data: Readable.from([Buffer.from('abcd')]) })

    expect((await mediaRequest('v1')).status).toBe(200)

    expect(requireFoldersMock).toHaveBeenCalledWith(TEST_USER)
    expect(isInsideMock).toHaveBeenCalledWith('v1', 'listen-a')
  })

  it('answers 404 without asking Drive for the file of another user', async () => {
    isInsideMock.mockResolvedValue(false)

    expect((await mediaRequest('v1')).status).toBe(404)
    expect(filesGetMock).not.toHaveBeenCalled()
  })

  it('returns the folders response as it is, without asking Drive', async () => {
    requireFoldersMock.mockResolvedValue(notConnected())

    expect((await mediaRequest('v1')).status).toBe(503)
    expect(isInsideMock).not.toHaveBeenCalled()
    expect(filesGetMock).not.toHaveBeenCalled()
  })

  it('streams the requested byte range from Drive as 206 Partial Content', async () => {
    filesGetMock.mockResolvedValue({
      status: 206,
      headers: { 'content-type': 'video/mp4', 'content-length': '4', 'content-range': 'bytes 100-103/5000', 'content-disposition': 'attachment' },
      data: Readable.from([Buffer.from('abcd')]),
    })

    const res = await mediaRequest('v1', 'bytes=100-103')

    expect(filesGetMock).toHaveBeenCalledWith(
      { fileId: 'v1', alt: 'media', supportsAllDrives: true },
      { responseType: 'stream', headers: { Range: 'bytes=100-103' } },
    )
    expect(res.status).toBe(206)
    expect(res.headers.get('content-type')).toBe('video/mp4')
    expect(res.headers.get('content-length')).toBe('4')
    expect(res.headers.get('content-range')).toBe('bytes 100-103/5000')
    expect(res.headers.get('accept-ranges')).toBe('bytes')
    expect(res.headers.get('content-disposition')).toBeNull()
    expect(await res.text()).toBe('abcd')
  })

  it('refuses files that are not video or audio', async () => {
    const stream = Readable.from([Buffer.from('secret')])
    filesGetMock.mockResolvedValue({ status: 200, headers: { 'content-type': 'application/json' }, data: stream })

    const res = await mediaRequest('doc1')

    expect(res.status).toBe(415)
    expect(stream.destroyed).toBe(true)
  })

  it('passes on Drive’s 416 for a range past the end of the file', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    filesGetMock.mockRejectedValue(Object.assign(new Error('Range Not Satisfiable'), { response: { status: 416 } }))

    const res = await mediaRequest('v1', 'bytes=999999-')

    expect(res.status).toBe(416)
  })
})

describe('GET /api/luisteren/lessons/[folderId]', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    mockUserFolders()
  })

  it('requires login', async () => {
    requireUserMock.mockImplementation(async () => loggedOut())

    expect((await lessonRequest('f1', 'v1')).status).toBe(401)
    expect(filesListMock).not.toHaveBeenCalled()
  })

  it('answers 403 for a user without access', async () => {
    requireUserMock.mockImplementation(async () => noAccess())

    expect((await lessonRequest('f1', 'v1')).status).toBe(403)
    expect(filesListMock).not.toHaveBeenCalled()
  })

  it('needs a valid file id', async () => {
    expect((await lessonRequest('f1')).status).toBe(400)
    expect((await lessonRequest('f1', 'bad!id')).status).toBe(400)
  })

  it('returns the media file and the transcript from the .srt of the same name', async () => {
    filesListMock.mockResolvedValue({ data: { files: [
      { id: 'v1', name: 'Les 14.mp4', mimeType: 'video/mp4' },
      { id: 's1', name: 'Les 14.srt', mimeType: 'application/x-subrip' },
    ] } })
    filesGetMock.mockImplementation(({ fields }: { fields?: string }) =>
      Promise.resolve({ data: fields === 'mimeType' ? { mimeType: 'application/x-subrip' } : '1\n00:00:01,000 --> 00:00:02,500\nHallo daar.' })
    )

    const res = await lessonRequest('f1', 'v1')

    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({
      id: 'f1',
      name: 'Les 14',
      mediaFileId: 'v1',
      isAudio: false,
      subtitleFileName: 'Les 14.srt',
      subtitleFileId: 's1',
      cues: [{ start: 1, end: 2.5, text: 'Hallo daar.' }],
    })
  })

  it('still returns the lesson, without cues, when the .srt with the same name is missing', async () => {
    filesListMock.mockResolvedValue({ data: { files: [
      { id: 'v1', name: 'Les 14.mp4', mimeType: 'video/mp4' },
      { id: 's1', name: 'generated.nl.srt', mimeType: 'application/x-subrip' },
    ] } })

    const res = await lessonRequest('f1', 'v1')

    expect(res.status).toBe(200)
    expect(await res.json()).toMatchObject({ subtitleFileName: 'Les 14.srt', subtitleFileId: null, cues: [] })
  })

  it('only reads a folder inside the Luisteren folder of the logged-in user', async () => {
    filesListMock.mockResolvedValue({ data: { files: [{ id: 'v1', name: 'Les 14.mp4', mimeType: 'video/mp4' }] } })

    expect((await lessonRequest('f1', 'v1')).status).toBe(200)

    expect(requireFoldersMock).toHaveBeenCalledWith(TEST_USER)
    expect(isInsideMock).toHaveBeenCalledWith('f1', 'listen-a')
  })

  it('answers 404 without listing the folder of another user', async () => {
    isInsideMock.mockResolvedValue(false)

    expect((await lessonRequest('f1', 'v1')).status).toBe(404)
    expect(filesListMock).not.toHaveBeenCalled()
  })

  it('returns the folders response as it is, without asking Drive', async () => {
    requireFoldersMock.mockResolvedValue(notConnected())

    expect((await lessonRequest('f1', 'v1')).status).toBe(503)
    expect(isInsideMock).not.toHaveBeenCalled()
    expect(filesListMock).not.toHaveBeenCalled()
  })

  it('returns 404 when the file is not in the folder', async () => {
    filesListMock.mockResolvedValue({ data: { files: [{ id: 'v1', name: 'Les 14.mp4', mimeType: 'video/mp4' }] } })

    expect((await lessonRequest('f1', 'v2')).status).toBe(404)
  })
})

describe('GET /api/luisteren/tree', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    mockUserFolders()
  })

  it('requires login', async () => {
    requireUserMock.mockImplementation(async () => loggedOut())

    expect((await getTree()).status).toBe(401)
    expect(filesListMock).not.toHaveBeenCalled()
  })

  it('answers 403 for a user without access', async () => {
    requireUserMock.mockImplementation(async () => noAccess())

    expect((await getTree()).status).toBe(403)
    expect(filesListMock).not.toHaveBeenCalled()
  })

  it('returns the folders response as it is (not connected, users folder not set), without asking Drive', async () => {
    requireFoldersMock.mockResolvedValue(notConnected())
    expect((await getTree()).status).toBe(503)

    requireFoldersMock.mockResolvedValue({ response: NextResponse.json({ error: 'niet ingesteld' }, { status: 501 }) })
    expect((await getTree()).status).toBe(501)

    expect(requireFoldersMock).toHaveBeenCalledWith(TEST_USER)
    expect(filesListMock).not.toHaveBeenCalled()
  })

  it('returns the tree of the Luisteren folder of the logged-in user', async () => {
    filesListMock.mockImplementation(({ q }: { q: string }) => Promise.resolve({ data: { files: q.startsWith("'listen-a'")
      ? [{ id: 'f1', name: 'Les 14', mimeType: 'application/vnd.google-apps.folder' }]
      : [{ id: 'v1', name: 'Les 14.mp4', mimeType: 'video/mp4' }] } }))

    const res = await getTree()

    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({
      id: 'listen-a', name: '', files: [],
      folders: [{ id: 'f1', name: 'Les 14', folders: [], files: [{ id: 'v1', name: 'Les 14.mp4', hasSubtitles: false }] }],
    })
  })
})
