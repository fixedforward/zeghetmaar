// @vitest-environment node
import { describe, it, expect, vi, beforeAll, beforeEach } from 'vitest'
import { NextRequest } from 'next/server'
import { useMemoryMongoStore } from './helpers/memoryMongo'
import { USER_A, addTestUserAsync, loginAs } from './helpers/testUsers'
import { PASSWORD_TOO_SHORT, hashPasswordAsync, verifyPasswordAsync } from '../lib/password'
import { checkPasswordLoginAsync } from '../lib/passwordLogin'
import type { AppStore, AppUser, UserStore } from '../lib/store/types'

const { authMock, store, storeForUser } = vi.hoisted(() => ({
  authMock: vi.fn(),
  store: {} as AppStore,
  storeForUser: vi.fn<(userId: string) => UserStore>(),
}))

vi.mock('@/auth', () => ({ auth: authMock }))
vi.mock('@/app/lib/store', () => ({ store, storeForUser }))

import { PUT } from '../api/me/password/route'

const OLD_PASSWORD = 'old password 1'
const NEW_PASSWORD = 'new password 2'

const put = (body: unknown) =>
  PUT(new NextRequest('http://localhost/api/me/password', { method: 'PUT', body: JSON.stringify(body) }))

describe('PUT /api/me/password', () => {
  useMemoryMongoStore(store, storeForUser)

  let ann: AppUser
  let oldHash: string

  beforeAll(async () => {
    oldHash = await hashPasswordAsync(OLD_PASSWORD)
  })

  beforeEach(async () => {
    ann = await addTestUserAsync(store, USER_A)
    loginAs(authMock, USER_A)
  })

  const givePassword = () => store.users.setPasswordHashAsync(ann.id, oldHash)

  it('requires login', async () => {
    loginAs(authMock, null)

    expect((await put({ newPassword: NEW_PASSWORD })).status).toBe(401)
    expect(await store.users.getPasswordHashAsync(ann.id)).toBeNull()
  })

  it('answers 403 for an email that is not a user', async () => {
    loginAs(authMock, 'stranger@example.com')

    expect((await put({ newPassword: NEW_PASSWORD })).status).toBe(403)
  })

  it('lets a user without a password set one without currentPassword', async () => {
    const res = await put({ newPassword: NEW_PASSWORD })

    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ ok: true })
    expect((await store.users.getByIdAsync(ann.id))?.hasPassword).toBe(true)
    expect((await checkPasswordLoginAsync(USER_A, NEW_PASSWORD))?.email).toBe(USER_A)
  })

  it('changes the password when currentPassword is right', async () => {
    await givePassword()

    const res = await put({ currentPassword: OLD_PASSWORD, newPassword: NEW_PASSWORD })

    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ ok: true })
    expect(await checkPasswordLoginAsync(USER_A, NEW_PASSWORD)).not.toBeNull()
    expect(await checkPasswordLoginAsync(USER_A, OLD_PASSWORD)).toBeNull()
  })

  it('answers 400 for a wrong or missing currentPassword and keeps the old password', async () => {
    await givePassword()

    for (const body of [{ currentPassword: 'wrong password', newPassword: NEW_PASSWORD }, { newPassword: NEW_PASSWORD }]) {
      const res = await put(body)

      expect(res.status).toBe(400)
      expect(await res.json()).toEqual({ error: 'Je huidige wachtwoord klopt niet.' })
    }
    expect(await verifyPasswordAsync(OLD_PASSWORD, (await store.users.getPasswordHashAsync(ann.id))!)).toBe(true)
  })

  it('answers 400 for a new password that is too short', async () => {
    for (const newPassword of ['short', undefined, 1234567890]) {
      const res = await put({ newPassword })

      expect(res.status).toBe(400)
      expect(await res.json()).toEqual({ error: PASSWORD_TOO_SHORT })
    }
    expect(await store.users.getPasswordHashAsync(ann.id)).toBeNull()
  })

  it('checks the new password before the current one', async () => {
    await givePassword()

    const res = await put({ currentPassword: 'wrong password', newPassword: 'short' })

    expect(await res.json()).toEqual({ error: PASSWORD_TOO_SHORT })
  })
})
