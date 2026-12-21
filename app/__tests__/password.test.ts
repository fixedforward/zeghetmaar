// @vitest-environment node
import { describe, it, expect } from 'vitest'
import { MIN_PASSWORD_LENGTH, hashPasswordAsync, isValidPassword, verifyPasswordAsync } from '../lib/password'

describe('isValidPassword', () => {
  it('needs at least 10 characters', () => {
    expect(MIN_PASSWORD_LENGTH).toBe(10)
    expect(isValidPassword('a'.repeat(9))).toBe(false)
    expect(isValidPassword('a'.repeat(10))).toBe(true)
  })

  it('counts spaces and does not trim', () => {
    expect(isValidPassword(' '.repeat(10))).toBe(true)
    expect(isValidPassword(`  ${'a'.repeat(8)}  `)).toBe(true)
  })

  it('refuses a value that is not a string', () => {
    for (const value of [undefined, null, 1234567890, ['abcdefghij'], {}]) {
      expect(isValidPassword(value)).toBe(false)
    }
  })
})

describe('hashPasswordAsync and verifyPasswordAsync', () => {
  it('makes a scrypt$salt$key hash and a different one every time', async () => {
    const first = await hashPasswordAsync('correct horse')
    const second = await hashPasswordAsync('correct horse')

    expect(first).toMatch(/^scrypt\$[0-9a-f]{32}\$[0-9a-f]{128}$/)
    expect(second).not.toBe(first)
  })

  it('accepts only the right password', async () => {
    const stored = await hashPasswordAsync('correct horse')

    expect(await verifyPasswordAsync('correct horse', stored)).toBe(true)
    expect(await verifyPasswordAsync('correct horsf', stored)).toBe(false)
    expect(await verifyPasswordAsync('', stored)).toBe(false)
  })

  it('answers false for a malformed stored hash', async () => {
    for (const stored of ['', 'garbage', 'scrypt$only', 'scrypt$zz$zz', 'bcrypt$00$00', 'scrypt$00$00$00']) {
      expect(await verifyPasswordAsync('correct horse', stored)).toBe(false)
    }
  })
})
