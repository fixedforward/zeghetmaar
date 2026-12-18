// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from 'vitest'

const { authMock, getDbMock, commandMock } = vi.hoisted(() => ({
  authMock: vi.fn(),
  getDbMock: vi.fn(),
  commandMock: vi.fn(),
}))

vi.mock('@/auth', () => ({ auth: authMock }))
vi.mock('@/app/lib/mongoClient', () => ({ getMongoDbAsync: getDbMock }))

import { GET } from '../api/health/mongo/route'

describe('GET /api/health/mongo', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    authMock.mockResolvedValue({ user: { email: 'me@example.com' } })
    getDbMock.mockResolvedValue({ command: commandMock })
    commandMock.mockResolvedValue({ ok: 1 })
  })

  it('requires login', async () => {
    authMock.mockResolvedValue(null)

    expect((await GET()).status).toBe(401)
    expect(getDbMock).not.toHaveBeenCalled()
  })

  it('pings Mongo', async () => {
    const res = await GET()

    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ ok: true, ms: expect.any(Number) })
    expect(commandMock).toHaveBeenCalledWith({ ping: 1 })
  })

  it('is a 503 with only the error name when the connect fails', async () => {
    const err = new Error('connect to mongodb+srv://u:secret@cluster.example.net timed out')
    err.name = 'MongoServerSelectionError'
    getDbMock.mockRejectedValue(err)
    vi.spyOn(console, 'error').mockImplementation(() => {})

    const res = await GET()
    const body = await res.json()

    expect(res.status).toBe(503)
    expect(body).toEqual({ ok: false, error: 'Geen verbinding met MongoDB (MongoServerSelectionError).' })
    expect(JSON.stringify(body)).not.toContain('secret')
  })
})
