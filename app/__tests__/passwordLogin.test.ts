// @vitest-environment node
import { describe, it, expect, vi, beforeAll, beforeEach } from 'vitest'
import { useMemoryMongoStore } from './helpers/memoryMongo'
import { USER_A, USER_B, addTestUserAsync } from './helpers/testUsers'
import { hashPasswordAsync } from '../lib/password'
import type { AppStore, UserStore } from '../lib/store/types'

const { store, storeForUser } = vi.hoisted(() => ({
  store: {} as AppStore,
  storeForUser: vi.fn<(userId: string) => UserStore>(),
}))

vi.mock('@/app/lib/store', () => ({ store, storeForUser }))

import { checkPasswordLoginAsync } from '../lib/passwordLogin'

const PASSWORD = 'correct horse'

describe('checkPasswordLoginAsync', () => {
  useMemoryMongoStore(store, storeForUser)

  let hash: string

  beforeAll(async () => {
    hash = await hashPasswordAsync(PASSWORD)
  })

  beforeEach(async () => {
    const ann = await addTestUserAsync(store, USER_A)
    await store.users.setPasswordHashAsync(ann.id, hash)
  })

  it('returns the user for the right password, also with the email in another case', async () => {
    const user = await checkPasswordLoginAsync(USER_A, PASSWORD)
    const otherCase = await checkPasswordLoginAsync(USER_A.toUpperCase(), PASSWORD)

    expect(user?.email).toBe(USER_A)
    expect(otherCase?.email).toBe(USER_A)
    expect(user).not.toHaveProperty('passwordHash')
  })

  it('returns null for a wrong password', async () => {
    expect(await checkPasswordLoginAsync(USER_A, 'wrong password')).toBeNull()
  })

  it('returns null for an unknown email', async () => {
    expect(await checkPasswordLoginAsync('nobody@example.com', PASSWORD)).toBeNull()
  })

  it('returns null for a disabled user', async () => {
    const ann = await store.users.getByEmailAsync(USER_A)
    await store.users.setDisabledAsync(ann!.id, true)

    expect(await checkPasswordLoginAsync(USER_A, PASSWORD)).toBeNull()
  })

  it('returns null for a user without a password', async () => {
    await addTestUserAsync(store, USER_B)

    expect(await checkPasswordLoginAsync(USER_B, PASSWORD)).toBeNull()
    expect(await checkPasswordLoginAsync(USER_B, '')).toBeNull()
  })

  it('returns null for input that is not a string', async () => {
    expect(await checkPasswordLoginAsync(undefined, PASSWORD)).toBeNull()
    expect(await checkPasswordLoginAsync(USER_A, undefined)).toBeNull()
    expect(await checkPasswordLoginAsync({ $ne: '' }, PASSWORD)).toBeNull()
    expect(await checkPasswordLoginAsync(USER_A, { $ne: '' })).toBeNull()
    expect(await checkPasswordLoginAsync(null, null)).toBeNull()
  })
})
