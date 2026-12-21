import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto'

export const MIN_PASSWORD_LENGTH = 10
export const PASSWORD_TOO_SHORT = 'Het wachtwoord moet minstens 10 tekens hebben.'

const SALT_BYTES = 16
const KEY_BYTES = 64
const HEX = /^[0-9a-f]+$/i

export function isValidPassword(value: unknown): value is string {
  return typeof value === 'string' && value.length >= MIN_PASSWORD_LENGTH
}

const deriveKeyAsync = (password: string, salt: Buffer, keyLength: number) =>
  new Promise<Buffer>((resolve, reject) => {
    scrypt(password, salt, keyLength, (error, key) => (error ? reject(error) : resolve(key)))
  })

export async function hashPasswordAsync(password: string): Promise<string> {
  const salt = randomBytes(SALT_BYTES)
  const key = await deriveKeyAsync(password, salt, KEY_BYTES)
  return `scrypt$${salt.toString('hex')}$${key.toString('hex')}`
}

export async function verifyPasswordAsync(password: string, stored: string): Promise<boolean> {
  if (typeof password !== 'string' || typeof stored !== 'string') return false
  const [scheme, saltHex, keyHex, ...rest] = stored.split('$')
  if (scheme !== 'scrypt' || rest.length > 0 || !saltHex || !keyHex) return false
  if (!HEX.test(saltHex) || !HEX.test(keyHex) || saltHex.length % 2 !== 0 || keyHex.length % 2 !== 0) return false
  const expected = Buffer.from(keyHex, 'hex')
  try {
    const actual = await deriveKeyAsync(password, Buffer.from(saltHex, 'hex'), expected.length)
    return actual.length === expected.length && timingSafeEqual(actual, expected)
  } catch {
    return false
  }
}
