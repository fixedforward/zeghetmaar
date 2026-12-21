import { store } from '@/app/lib/store'
import { verifyPasswordAsync } from './password'
import type { AppUser } from './store/types'

export async function checkPasswordLoginAsync(email: unknown, password: unknown): Promise<AppUser | null> {
  if (typeof email !== 'string' || typeof password !== 'string') return null
  const user = await store.users.getByEmailAsync(email)
  if (!user || user.disabled) return null
  const hash = await store.users.getPasswordHashAsync(user.id)
  if (!hash || !(await verifyPasswordAsync(password, hash))) return null
  return user
}
