// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { NextRequest, NextResponse } from 'next/server'
import { TEST_USER, loggedInAs, loggedOut, noAccess } from './helpers/currentUserMock'

const {
  requireUserMock, requireFoldersMock, isInsideMock, usageMock, filesListMock, filesGetMock, filesUpdateMock, userFilesCreateMock, userFilesUpdateMock, userClientTokenMock, getBucketMock, startUploadMock,
} = vi.hoisted(() => ({
  requireUserMock: vi.fn(),
  requireFoldersMock: vi.fn(),
  isInsideMock: vi.fn(),
  usageMock: vi.fn(),
  filesListMock: vi.fn(),
  filesGetMock: vi.fn(),
  filesUpdateMock: vi.fn(),
  userFilesCreateMock: vi.fn(),
  userFilesUpdateMock: vi.fn(),
  userClientTokenMock: vi.fn(),
  getBucketMock: vi.fn(),
  startUploadMock: vi.fn(),
}))

vi.mock('@/app/lib/currentUser', () => ({ requireUserAsync: requireUserMock }))
vi.mock('@/app/lib/config', () => ({ config: { database: {} } }))
vi.mock('@/app/lib/userFolders', async importOriginal => ({
  ...(await importOriginal<typeof import('@/app/lib/userFolders')>()),
  requireUserFoldersAsync: requireFoldersMock,
}))
vi.mock('@/app/lib/driveFolder', async importOriginal => ({
  ...(await importOriginal<typeof import('@/app/lib/driveFolder')>()),
  isInsideFolderAsync: isInsideMock,
  getFolderUsageBytesAsync: usageMock,
}))
vi.mock('@/app/lib/store', () => ({ store: { settings: { getDriveBucketAsync: getBucketMock } } }))
vi.mock('@/app/lib/driveClient', () => ({
  getDriveClient: () => ({ files: { list: filesListMock, get: filesGetMock, update: filesUpdateMock } }),
  getUserDriveClient: (token: string) => {
    userClientTokenMock(token)
    return { files: { create: userFilesCreateMock, update: userFilesUpdateMock } }
  },
}))
vi.mock('@/app/lib/driveUpload', () => ({ startResumableUploadAsync: startUploadMock }))

import { POST as startUpload } from '../api/luisteren/upload/route'
import { POST as addSubtitles } from '../api/luisteren/subtitles/route'
import { DELETE as deleteMedia } from '../api/luisteren/media/[id]/route'
import { STORAGE_FULL, STORAGE_LIMIT_BYTES } from '../lib/storageQuota'

const DRIVE_NOT_CONNECTED = 'Drive is niet gekoppeld. Vraag de beheerder om Drive te koppelen.'
const FOLDERS = { root: 'root-a', listening: 'listen-a', vocabulary: 'vocab-a', bin: 'bin-a' }
const BUCKET = { email: 'bucket@example.com', refreshToken: 'bucket-token' }
const FOLDER_MIME = 'application/vnd.google-apps.folder'
const VIDEO_ID = '1AbCdEfGhIjKlMnOpQrStUvWxYz012345'
const SRT = '1\n00:00:01,000 --> 00:00:02,000\nHallo\n\n2\n00:00:03,000 --> 00:00:04,000\nDag\n'

const VIDEO = { name: 'Les 1.mp4', size: 5000, mimeType: 'video/mp4' }

const postUpload = (body: unknown, headers: Record<string, string> = {}) =>
  startUpload(new NextRequest('http://localhost/api/luisteren/upload', { method: 'POST', body: JSON.stringify(body), headers }))

function postSubtitles(fields: Record<string, string>, file: Blob | null = new Blob([SRT], { type: 'application/x-subrip' }), fileName = 'ondertitels.srt') {
  const form = new FormData()
  if (file) form.append('file', file, fileName)
  for (const [key, value] of Object.entries(fields)) form.append(key, value)
  return addSubtitles(new NextRequest('http://localhost/api/luisteren/subtitles', { method: 'POST', body: form }))
}

const removeVideo = (id = VIDEO_ID) =>
  deleteMedia(new NextRequest(`http://localhost/api/luisteren/media/${id}`, { method: 'DELETE' }), { params: Promise.resolve({ id }) })

beforeEach(() => {
  vi.resetAllMocks()
  requireUserMock.mockImplementation(async () => loggedInAs())
  requireFoldersMock.mockResolvedValue({ folders: FOLDERS })
  isInsideMock.mockResolvedValue(true)
  usageMock.mockResolvedValue(0)
  getBucketMock.mockResolvedValue(BUCKET)
  startUploadMock.mockResolvedValue('https://upload.example.com/session-1')
  filesListMock.mockResolvedValue({ data: { files: [] } })
  userFilesCreateMock.mockResolvedValue({ data: { id: 'new-id' } })
  userFilesUpdateMock.mockResolvedValue({ data: { id: 'existing-srt' } })
  filesUpdateMock.mockResolvedValue({ data: {} })
})

const everyRoute = () => [
  () => postUpload(VIDEO),
  () => postSubtitles({ videoId: VIDEO_ID }),
]

const expectNothingHappened = () => {
  expect(requireFoldersMock).not.toHaveBeenCalled()
  expect(getBucketMock).not.toHaveBeenCalled()
  expect(usageMock).not.toHaveBeenCalled()
  expect(startUploadMock).not.toHaveBeenCalled()
  expect(filesListMock).not.toHaveBeenCalled()
  expect(filesGetMock).not.toHaveBeenCalled()
  expect(userFilesCreateMock).not.toHaveBeenCalled()
  expect(userFilesUpdateMock).not.toHaveBeenCalled()
}

describe('login and access', () => {
  it('answers 401 on every route when logged out', async () => {
    requireUserMock.mockImplementation(async () => loggedOut())

    for (const call of everyRoute()) expect((await call()).status).toBe(401)
    expectNothingHappened()
  })

  it('answers 403 on every route for a user without access', async () => {
    requireUserMock.mockImplementation(async () => noAccess())

    for (const call of everyRoute()) expect((await call()).status).toBe(403)
    expectNothingHappened()
  })

  it('passes the folders response of requireUserFoldersAsync on as it is', async () => {
    requireFoldersMock.mockResolvedValue({ response: NextResponse.json({ error: 'niet ingesteld' }, { status: 501 }) })

    for (const call of everyRoute()) expect((await call()).status).toBe(501)
    expect(requireFoldersMock).toHaveBeenCalledWith(TEST_USER)
    expect(startUploadMock).not.toHaveBeenCalled()
    expect(userFilesCreateMock).not.toHaveBeenCalled()
  })
})

describe('POST /api/luisteren/upload', () => {
  it('refuses a bad body', async () => {
    for (const body of [
      {},
      { ...VIDEO, name: 3 },
      { ...VIDEO, name: undefined },
      { ...VIDEO, size: 0 },
      { ...VIDEO, size: -5 },
      { ...VIDEO, size: '5000' },
      { ...VIDEO, mimeType: undefined },
    ]) {
      expect((await postUpload(body)).status, JSON.stringify(body)).toBe(400)
    }
    expect((await startUpload(new NextRequest('http://localhost/api/luisteren/upload', { method: 'POST', body: 'no json' }))).status).toBe(400)
    expect(startUploadMock).not.toHaveBeenCalled()
  })

  it('refuses a file that is not an .mp3 or .mp4 video or audio file', async () => {
    const wrongName = await postUpload({ ...VIDEO, name: 'foto.jpg' })
    expect(wrongName.status).toBe(415)
    expect((await wrongName.json()).error).toBe('Alleen .mp3- of .mp4-bestanden.')
    expect((await postUpload({ ...VIDEO, mimeType: 'image/jpeg' })).status).toBe(415)
    expect(startUploadMock).not.toHaveBeenCalled()
    expect(userFilesCreateMock).not.toHaveBeenCalled()
  })

  it('answers 503 when Drive is not connected, or when Google refuses the bucket token', async () => {
    getBucketMock.mockResolvedValueOnce(null)
    const notConnected = await postUpload(VIDEO)
    expect(notConnected.status).toBe(503)
    expect((await notConnected.json()).error).toBe(DRIVE_NOT_CONNECTED)
    expect(startUploadMock).not.toHaveBeenCalled()

    startUploadMock.mockRejectedValue({ response: { data: { error: 'invalid_grant' } } })
    const revoked = await postUpload(VIDEO)
    expect(revoked.status).toBe(503)
    expect((await revoked.json()).error).toBe(DRIVE_NOT_CONNECTED)
  })

  it('answers 404 for a folderId outside the Luisteren folder of the user, without starting an upload', async () => {
    isInsideMock.mockImplementation(async (id: string) => id !== 'foreign-folder')

    const res = await postUpload({ ...VIDEO, folderId: 'foreign-folder' })

    expect(res.status).toBe(404)
    expect(isInsideMock).toHaveBeenCalledWith('foreign-folder', 'listen-a')
    expect(startUploadMock).not.toHaveBeenCalled()
  })

  it('lets the admin upload over 3 GB', async () => {
    requireUserMock.mockImplementation(async () => loggedInAs({ ...TEST_USER, isAdmin: true }))
    usageMock.mockResolvedValue(STORAGE_LIMIT_BYTES + 1)
    startUploadMock.mockResolvedValue('https://upload.example.com/s1')

    const res = await postUpload(VIDEO)

    expect(res.status).toBe(200)
    expect(usageMock).not.toHaveBeenCalled()
  })

  it('answers 413 over 3 GB, without starting an upload or making a folder', async () => {
    usageMock.mockResolvedValue(STORAGE_LIMIT_BYTES - 1000)

    const res = await postUpload({ ...VIDEO, size: 1001, newFolderName: 'Nieuwe serie' })

    expect(res.status).toBe(413)
    expect(await res.json()).toEqual({ error: STORAGE_FULL })
    expect(usageMock).toHaveBeenCalledWith('root-a', ['bin-a'])
    expect(startUploadMock).not.toHaveBeenCalled()
    expect(userFilesCreateMock).not.toHaveBeenCalled()
  })

  it('refuses a bad name for a new folder', async () => {
    expect((await postUpload({ ...VIDEO, newFolderName: '../serie' })).status).toBe(400)
    expect((await postUpload({ ...VIDEO, newFolderName: '  ' })).status).toBe(400)
    expect(startUploadMock).not.toHaveBeenCalled()
    expect(userFilesCreateMock).not.toHaveBeenCalled()
  })

  it('starts the upload in the Luisteren folder when no folder is given, with the origin of the request', async () => {
    const res = await postUpload(VIDEO, { 'x-forwarded-host': 'zeg.example.com', 'x-forwarded-proto': 'https' })

    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ uploadUrl: 'https://upload.example.com/session-1', folderId: 'listen-a' })
    expect(startUploadMock).toHaveBeenCalledWith('bucket-token', {
      name: 'Les 1.mp4', mimeType: 'video/mp4', size: 5000, parentId: 'listen-a', origin: 'https://zeg.example.com',
    })
    expect(userFilesCreateMock).not.toHaveBeenCalled()
  })

  it('uploads into a folder inside the Luisteren folder, or the Luisteren folder itself', async () => {
    const inside = await postUpload({ ...VIDEO, folderId: 'series-id' })
    expect((await inside.json()).folderId).toBe('series-id')
    expect(isInsideMock).toHaveBeenCalledWith('series-id', 'listen-a')
    expect(startUploadMock).toHaveBeenLastCalledWith('bucket-token', expect.objectContaining({ parentId: 'series-id' }))

    const root = await postUpload({ ...VIDEO, folderId: 'listen-a' })
    expect((await root.json()).folderId).toBe('listen-a')
  })

  it('makes a new subfolder under the Luisteren folder with the bucket client and uploads into it', async () => {
    userFilesCreateMock.mockResolvedValue({ data: { id: 'new-folder' } })

    const res = await postUpload({ ...VIDEO, newFolderName: 'Nieuwe serie' })

    expect(userClientTokenMock).toHaveBeenCalledWith('bucket-token')
    expect(userFilesCreateMock).toHaveBeenCalledOnce()
    expect(userFilesCreateMock.mock.calls[0][0].requestBody).toEqual({ name: 'Nieuwe serie', mimeType: FOLDER_MIME, parents: ['listen-a'] })
    expect(await res.json()).toEqual({ uploadUrl: 'https://upload.example.com/session-1', folderId: 'new-folder' })
    expect(startUploadMock).toHaveBeenCalledWith('bucket-token', expect.objectContaining({ parentId: 'new-folder' }))
  })

  it('reuses a folder with that name directly under Luisteren, ignoring the case', async () => {
    filesListMock.mockImplementation(({ q }: { q: string }) => Promise.resolve({ data: { files: q.startsWith("'listen-a'")
      ? [{ id: 'series-id', name: 'Series', mimeType: FOLDER_MIME }, { id: 'f2', name: 'Anders', mimeType: FOLDER_MIME }]
      : [] } }))

    const res = await postUpload({ ...VIDEO, newFolderName: 'series' })

    expect((await res.json()).folderId).toBe('series-id')
    expect(userFilesCreateMock).not.toHaveBeenCalled()
    expect(startUploadMock).toHaveBeenCalledWith('bucket-token', expect.objectContaining({ parentId: 'series-id' }))
  })

  it('returns 500 when Drive refuses to start the upload', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    startUploadMock.mockRejectedValue(new Error('boom'))

    const res = await postUpload(VIDEO)

    expect(res.status).toBe(500)
    expect((await res.json()).error).toBe('Kon het uploaden niet starten.')
  })
})

describe('POST /api/luisteren/subtitles', () => {
  beforeEach(() => {
    filesGetMock.mockResolvedValue({ data: { name: 'Les 1.mp4', parents: ['sub-folder'] } })
  })

  it('saves the .srt as <video name>.srt next to the video, written with the bucket client', async () => {
    const res = await postSubtitles({ videoId: VIDEO_ID })

    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ subtitleFileId: 'new-id' })
    expect(isInsideMock).toHaveBeenCalledWith(VIDEO_ID, 'listen-a')
    expect(filesGetMock).toHaveBeenCalledWith(expect.objectContaining({ fileId: VIDEO_ID }))
    expect(userClientTokenMock).toHaveBeenCalledWith('bucket-token')
    expect(userFilesCreateMock).toHaveBeenCalledOnce()
    expect(userFilesCreateMock.mock.calls[0][0].requestBody).toEqual({ name: 'Les 1.srt', parents: ['sub-folder'] })
    expect(userFilesCreateMock.mock.calls[0][0].media.body).toBeDefined()
    expect(userFilesUpdateMock).not.toHaveBeenCalled()
  })

  it('updates an existing .srt with that name instead of making a second one', async () => {
    filesListMock.mockImplementation(({ q }: { q: string }) => Promise.resolve({ data: { files: q.startsWith("'sub-folder'")
      ? [{ id: 'existing-srt', name: 'Les 1.srt', mimeType: 'application/x-subrip' }, { id: VIDEO_ID, name: 'Les 1.mp4', mimeType: 'video/mp4' }]
      : [] } }))

    const res = await postSubtitles({ videoId: VIDEO_ID })

    expect(await res.json()).toEqual({ subtitleFileId: 'existing-srt' })
    expect(userFilesUpdateMock).toHaveBeenCalledWith(expect.objectContaining({ fileId: 'existing-srt', media: expect.objectContaining({ body: SRT }) }))
    expect(userFilesCreateMock).not.toHaveBeenCalled()
  })

  it('does not check the storage quota', async () => {
    usageMock.mockResolvedValue(STORAGE_LIMIT_BYTES + 1)

    expect((await postSubtitles({ videoId: VIDEO_ID })).status).toBe(200)
    expect(usageMock).not.toHaveBeenCalled()
  })

  it('answers 404 without writing for the video of another user, or an id that is not a Drive id', async () => {
    isInsideMock.mockResolvedValue(false)
    expect((await postSubtitles({ videoId: VIDEO_ID })).status).toBe(404)

    isInsideMock.mockResolvedValue(true)
    expect((await postSubtitles({ videoId: '../etc' })).status).toBe(404)
    expect((await postSubtitles({})).status).toBe(404)

    expect(userFilesCreateMock).not.toHaveBeenCalled()
    expect(userFilesUpdateMock).not.toHaveBeenCalled()
  })

  it('refuses a file that is not an .srt, has no cues, is over 1 MB or is missing', async () => {
    const bad = [
      await postSubtitles({ videoId: VIDEO_ID }, new Blob([SRT]), 'ondertitels.txt'),
      await postSubtitles({ videoId: VIDEO_ID }, new Blob([''])),
      await postSubtitles({ videoId: VIDEO_ID }, new Blob(['geen ondertitels hier'])),
      await postSubtitles({ videoId: VIDEO_ID }, new Blob([SRT + 'x'.repeat(1024 * 1024)])),
      await postSubtitles({ videoId: VIDEO_ID }, null),
    ]

    for (const res of bad) {
      expect(res.status).toBe(400)
      expect((await res.json()).error).toBe('Geen geldig .srt-bestand.')
    }
    expect(userFilesCreateMock).not.toHaveBeenCalled()
    expect(userFilesUpdateMock).not.toHaveBeenCalled()
  })

  it('answers 503 when Drive is not connected, or when Google refuses the bucket token', async () => {
    getBucketMock.mockResolvedValueOnce(null)
    const notConnected = await postSubtitles({ videoId: VIDEO_ID })
    expect(notConnected.status).toBe(503)
    expect((await notConnected.json()).error).toBe(DRIVE_NOT_CONNECTED)
    expect(userFilesCreateMock).not.toHaveBeenCalled()

    userFilesCreateMock.mockRejectedValue({ response: { data: { error: 'invalid_grant' } } })
    expect((await postSubtitles({ videoId: VIDEO_ID })).status).toBe(503)
  })
})

describe('DELETE /api/luisteren/media/[id]', () => {
  const answerDrive = (siblings: { id: string, name: string, mimeType: string }[], video = { name: 'Les 1.mp4', mimeType: 'video/mp4', parents: ['sub-folder'] }) => {
    filesGetMock.mockResolvedValue({ data: video })
    filesListMock.mockImplementation(({ q }: { q: string }) => Promise.resolve({ data: { files: q.startsWith("'sub-folder'") ? siblings : [] } }))
  }
  const movedIds = () => filesUpdateMock.mock.calls.map(([args]) => args.fileId)

  it('answers 401 when logged out and 403 without access, without touching Drive', async () => {
    requireUserMock.mockImplementation(async () => loggedOut())
    expect((await removeVideo()).status).toBe(401)
    requireUserMock.mockImplementation(async () => noAccess())
    expect((await removeVideo()).status).toBe(403)

    expect(requireFoldersMock).not.toHaveBeenCalled()
    expect(filesGetMock).not.toHaveBeenCalled()
    expect(filesListMock).not.toHaveBeenCalled()
    expect(filesUpdateMock).not.toHaveBeenCalled()
  })

  it('moves the video and its same-name .srt to the Afvalbak of the user, with the service account', async () => {
    answerDrive([
      { id: VIDEO_ID, name: 'Les 1.mp4', mimeType: 'video/mp4' },
      { id: 'srt-1', name: 'Les 1.srt', mimeType: 'application/x-subrip' },
      { id: 'srt-other', name: 'Les 2.srt', mimeType: 'application/x-subrip' },
    ])

    const res = await removeVideo()

    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ ok: true })
    expect(isInsideMock).toHaveBeenCalledWith(VIDEO_ID, 'listen-a')
    expect(movedIds().sort()).toEqual([VIDEO_ID, 'srt-1'].sort())
    for (const [args] of filesUpdateMock.mock.calls) {
      expect(args).toEqual(expect.objectContaining({ addParents: 'bin-a', removeParents: 'sub-folder' }))
    }
    expect(userFilesUpdateMock).not.toHaveBeenCalled()
  })

  it('moves a video without an .srt alone', async () => {
    answerDrive([{ id: VIDEO_ID, name: 'Les 1.mp4', mimeType: 'video/mp4' }, { id: 'srt-other', name: 'Les 2.srt', mimeType: 'application/x-subrip' }])

    expect((await removeVideo()).status).toBe(200)

    expect(movedIds()).toEqual([VIDEO_ID])
    expect(filesUpdateMock).toHaveBeenCalledWith(expect.objectContaining({ addParents: 'bin-a', removeParents: 'sub-folder' }))
  })

  it('answers 404 without moving anything for a file of another user, or an id that is not a Drive id', async () => {
    answerDrive([])
    isInsideMock.mockResolvedValue(false)
    expect((await removeVideo()).status).toBe(404)

    isInsideMock.mockResolvedValue(true)
    expect((await removeVideo('../etc')).status).toBe(400)

    expect(filesUpdateMock).not.toHaveBeenCalled()
  })

  it('answers 404 without moving anything for a file that is not an .mp3 or .mp4 file', async () => {
    answerDrive([], { name: 'foto.jpg', mimeType: 'image/jpeg', parents: ['sub-folder'] })

    expect((await removeVideo()).status).toBe(404)
    expect(filesUpdateMock).not.toHaveBeenCalled()
  })
})
