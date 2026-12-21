export const MIN_PASSWORD_LENGTH = 10
export const PASSWORD_TOO_SHORT = 'Het wachtwoord moet minstens 10 tekens hebben.'

export function isValidPassword(value: unknown): value is string {
  throw new Error('Not implemented')
}

export async function hashPasswordAsync(password: string): Promise<string> {
  throw new Error('Not implemented')
}

export async function verifyPasswordAsync(password: string, stored: string): Promise<boolean> {
  throw new Error('Not implemented')
}
