// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { NextRequest } from 'next/server'

const { authMock, deleteWordMock } = vi.hoisted(() => ({
  authMock: vi.fn(),
  deleteWordMock: vi.fn(),
}))

vi.mock('@/auth', () => ({ auth: authMock }))
vi.mock('@/app/lib/store', () => ({ store: { phrases: { deleteAsync: deleteWordMock } } }))

import { DELETE } from '../api/words/route'

const deleteRequest = (id: string) =>
  new NextRequest('http://localhost/api/words', { method: 'DELETE', body: JSON.stringify({ id }), headers: { 'Content-Type': 'application/json' } })

describe('DELETE /api/words', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    authMock.mockResolvedValue({ user: { email: 'me@example.com' } })
  })

  it('deletes the word', async () => {
    deleteWordMock.mockResolvedValue({ id: 'w1', word: 'fiets', meanings: [] })

    const res = await DELETE(deleteRequest('w1'))

    expect(res.status).toBe(200)
    expect(deleteWordMock).toHaveBeenCalledWith('w1')
  })

  it('answers 404 when the word does not exist', async () => {
    deleteWordMock.mockResolvedValue(null)

    expect((await DELETE(deleteRequest('nope'))).status).toBe(404)
  })
})
