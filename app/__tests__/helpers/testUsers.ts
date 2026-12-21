import type { Mock } from 'vitest'
import type { AppUser, GlobalStore } from '../../lib/store/types'

export const USER_A = 'ann@example.com'
export const USER_B = 'bob@example.com'

export async function addTestUserAsync(
  store: GlobalStore,
  email: string,
  options: { isAdmin?: boolean; disabled?: boolean } = {},
): Promise<AppUser> {
  const user = options.isAdmin ? await store.users.ensureAdminAsync(email) : await store.users.addAsync(email)
  if (!options.disabled) return user
  return (await store.users.setDisabledAsync(user.id, true)) ?? user
}

export function loginAs(authMock: Mock, email: string | null): void {
  authMock.mockResolvedValue(email ? { user: { email } } : null)
}
