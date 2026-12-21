// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { TEST_USER, loggedInAs, loggedOut, noAccess } from './helpers/currentUserMock'

const { authMock, videosMock, rootMock, requireUserMock, getAllByVideoMock } = vi.hoisted(() => ({
  authMock: vi.fn(),
  videosMock: vi.fn(),
  rootMock: vi.fn(),
  requireUserMock: vi.fn(),
  getAllByVideoMock: vi.fn(),
}))

vi.mock('@/auth', () => ({ auth: authMock }))
vi.mock('@/app/lib/currentUser', () => ({ requireUserAsync: requireUserMock }))
vi.mock('@/app/lib/driveListeningStore', () => ({
  getHardToHearVideosAsync: videosMock,
  getListeningRootFolderId: rootMock,
}))

import { GET } from '../api/luisteren/hard-to-hear/videos/route'

describe('GET /api/luisteren/hard-to-hear/videos', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    authMock.mockResolvedValue({ user: { email: TEST_USER.email } })
    requireUserMock.mockImplementation(async () => loggedInAs(TEST_USER, { hardToHear: { getAllByVideoAsync: getAllByVideoMock } }))
    rootMock.mockReturnValue('root1')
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

  it('is 501 when the Luisteren folder is not configured', async () => {
    rootMock.mockReturnValue(undefined)

    expect((await GET()).status).toBe(501)
  })

  it('returns the videos of the Luisteren folder, with the lines of the logged-in user', async () => {
    const videos = [{ key: 'a', name: 'A', folderId: 'root1', fileId: 'v1', phrases: [] }]
    videosMock.mockResolvedValue(videos)

    const res = await GET()

    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ videos })
    expect(videosMock).toHaveBeenCalledWith('root1', { getAllByVideoAsync: getAllByVideoMock })
  })

  it('is 500 when Drive fails', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    videosMock.mockRejectedValue(new Error('boom'))

    expect((await GET()).status).toBe(500)
  })
})
