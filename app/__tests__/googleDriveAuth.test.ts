// @vitest-environment node
import { describe, it, expect } from 'vitest'
import { isInvalidGrantError } from '../lib/googleDriveAuth'

describe('isInvalidGrantError', () => {
  it('spots an expired or revoked refresh token', () => {
    expect(isInvalidGrantError({ response: { data: { error: 'invalid_grant' } } })).toBe(true)
    expect(isInvalidGrantError(new Error('network'))).toBe(false)
    expect(isInvalidGrantError(null)).toBe(false)
  })
})
