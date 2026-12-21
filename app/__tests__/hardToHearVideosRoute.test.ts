// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { NextResponse } from 'next/server'
import { TEST_USER, loggedInAs, loggedOut, noAccess } from './helpers/currentUserMock'

const { videosMock, requireUserMock, requireFoldersMock, getAllByVideoMock } = vi.hoisted(() => ({
  videosMock: vi.fn(),
  requireUserMock: vi.fn(),
  requireFoldersMock: vi.fn(),
  getAllByVideoMock: vi.fn(),
}))

vi.mock('@/app/lib/currentUser', () => ({ requireUserAsync: requireUserMock }))
vi.mock('@/app/lib/userFolders', async importOriginal => ({
  ...(await importOriginal<typeof import('@/app/lib/userFolders')>()),
  requireUserFoldersAsync: requireFoldersMock,
}))
vi.mock('@/app/lib/driveListeningStore', async importOriginal => ({
  ...(await importOriginal<typeof import('@/app/lib/driveListeningStore')>()),
  getHardToHearVideosAsync: videosMock,
}))
vi.mock('@/app/lib/driveClient', () => ({ getDriveClient: vi.fn(), getUserDriveClient: vi.fn() }))
vi.mock('@/app/lib/config', () => ({ config: { database: {} } }))
vi.mock('@/app/lib/store', () => ({ store: {} }))

import { GET } from '../api/luisteren/hard-to-hear/videos/route'

describe('GET /api/luisteren/hard-to-hear/videos', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    requireUserMock.mockImplementation(async () => loggedInAs(TEST_USER, { hardToHear: { getAllByVideoAsync: getAllByVideoMock } }))
    requireFoldersMock.mockResolvedValue({ folders: { root: 'root-a', listening: 'listen-a', vocabulary: 'vocab-a', bin: 'bin-a' } })
  })

  it('requires login', async () => {
    requireUserMock.mockImplementation(async () => loggedOut())

    expect((await GET()).status).toBe(401)
    expect(videosMock).not.toHaveBeenCalled()
  })

  it('answers 403 for a user without access', async () => {
    requireUserMock.mockImplementation(async () => noAccess())

    expect((await GET()).status).toBe(403)
    expect(videosMock).not.toHaveBeenCalled()
  })

  it('returns the folders response as it is (not connected, users folder not set), without listing videos', async () => {
    requireFoldersMock.mockResolvedValue({ response: NextResponse.json({ error: 'Drive is niet gekoppeld. Vraag de beheerder om Drive te koppelen.' }, { status: 503 }) })
    expect((await GET()).status).toBe(503)

    requireFoldersMock.mockResolvedValue({ response: NextResponse.json({ error: 'niet ingesteld' }, { status: 501 }) })
    expect((await GET()).status).toBe(501)

    expect(requireFoldersMock).toHaveBeenCalledWith(TEST_USER)
    expect(videosMock).not.toHaveBeenCalled()
  })

  it('returns the videos of the Luisteren folder of the logged-in user, with their own lines', async () => {
    const videos = [{ key: 'a', name: 'A', folderId: 'listen-a', fileId: 'v1', phrases: [] }]
    videosMock.mockResolvedValue(videos)

    const res = await GET()

    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ videos })
    expect(videosMock).toHaveBeenCalledWith('listen-a', { getAllByVideoAsync: getAllByVideoMock })
  })

  it('is 500 when Drive fails', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    videosMock.mockRejectedValue(new Error('boom'))

    expect((await GET()).status).toBe(500)
  })
})
