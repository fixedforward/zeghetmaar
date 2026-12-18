// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from 'vitest'

const { setTokenMock } = vi.hoisted(() => ({ setTokenMock: vi.fn() }))
vi.mock('../lib/store', () => ({ store: { settings: { setGoogleRefreshTokenAsync: setTokenMock } } }))

import { isInvalidGrantError, saveGoogleRefreshTokenAsync } from '../lib/googleDriveAuth'

beforeEach(() => {
  vi.resetAllMocks()
})

describe('saveGoogleRefreshTokenAsync', () => {
  it('saves the refresh token for the email', async () => {
    await saveGoogleRefreshTokenAsync('me@example.com', 'refresh-1')

    expect(setTokenMock).toHaveBeenCalledWith('me@example.com', 'refresh-1')
  })

  it('saves nothing when Google sent no refresh token', async () => {
    await saveGoogleRefreshTokenAsync('me@example.com', undefined)

    expect(setTokenMock).not.toHaveBeenCalled()
  })

  it('does not break the login when saving fails', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    setTokenMock.mockRejectedValue(new Error('mongo down'))

    await expect(saveGoogleRefreshTokenAsync('me@example.com', 'refresh-1')).resolves.toBeUndefined()
  })
})

describe('isInvalidGrantError', () => {
  it('spots an expired or revoked refresh token', () => {
    expect(isInvalidGrantError({ response: { data: { error: 'invalid_grant' } } })).toBe(true)
    expect(isInvalidGrantError(new Error('network'))).toBe(false)
    expect(isInvalidGrantError(null)).toBe(false)
  })
})
