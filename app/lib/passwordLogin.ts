import type { AppUser } from './store/types'

export async function checkPasswordLoginAsync(email: unknown, password: unknown): Promise<AppUser | null> {
  throw new Error('Not implemented')
}
