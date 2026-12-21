// @vitest-environment node
import { describe, it, expect, vi } from 'vitest'
import { useMemoryMongoStore } from './helpers/memoryMongo'
import { USER_A, USER_B, addTestUserAsync, loginAs } from './helpers/testUsers'
import type { AppStore } from '../lib/store/types'

const { authMock, store, storeForUser } = vi.hoisted(() => ({
  authMock: vi.fn(),
  store: {} as AppStore,
  storeForUser: vi.fn(),
}))

vi.mock('@/auth', () => ({ auth: authMock }))
vi.mock('@/app/lib/store', () => ({ store, storeForUser }))

import {
  FORBIDDEN_MESSAGE,
  UNAUTHORIZED_MESSAGE,
  isAllowedSignInAsync,
  requireAdminAsync,
  requireUserAsync,
} from '../lib/currentUser'

describe('currentUser', () => {
  useMemoryMongoStore(store, storeForUser)

  describe('requireUserAsync', () => {
    it('answers 401 without a session', async () => {
      loginAs(authMock, null)

      const current = await requireUserAsync()

      expect(current.response?.status).toBe(401)
      expect(await current.response?.json()).toEqual({ error: UNAUTHORIZED_MESSAGE })
    })

    it('answers 401 for a session without an email', async () => {
      authMock.mockResolvedValue({ user: {} })

      const current = await requireUserAsync()

      expect(current.response?.status).toBe(401)
      expect(await current.response?.json()).toEqual({ error: UNAUTHORIZED_MESSAGE })
    })

    it('answers 403 for an unknown email', async () => {
      loginAs(authMock, USER_A)

      const current = await requireUserAsync()

      expect(current.response?.status).toBe(403)
      expect(await current.response?.json()).toEqual({ error: FORBIDDEN_MESSAGE })
    })

    it('answers 403 for a disabled user', async () => {
      await addTestUserAsync(store, USER_A, { disabled: true })
      loginAs(authMock, USER_A)

      const current = await requireUserAsync()

      expect(current.response?.status).toBe(403)
      expect(await current.response?.json()).toEqual({ error: FORBIDDEN_MESSAGE })
    })

    it('gives an active user and their own store', async () => {
      const ann = await addTestUserAsync(store, USER_A)
      await addTestUserAsync(store, USER_B)
      loginAs(authMock, USER_A.toUpperCase())

      const current = await requireUserAsync()

      expect(current.response).toBeUndefined()
      expect(current.user).toEqual(ann)
      expect(storeForUser).toHaveBeenCalledWith(ann.id)
      await current.store?.notes.addAsync('Titel', 'Tekst')
      loginAs(authMock, USER_B)
      const other = await requireUserAsync()
      expect(await current.store?.notes.getAllAsync()).toHaveLength(1)
      expect(await other.store?.notes.getAllAsync()).toEqual([])
    })
  })

  describe('requireAdminAsync', () => {
    it('answers 401 without a session', async () => {
      loginAs(authMock, null)

      const current = await requireAdminAsync()

      expect(current.response?.status).toBe(401)
      expect(await current.response?.json()).toEqual({ error: UNAUTHORIZED_MESSAGE })
    })

    it('answers 403 for a user who is not an admin', async () => {
      await addTestUserAsync(store, USER_A)
      loginAs(authMock, USER_A)

      const current = await requireAdminAsync()

      expect(current.response?.status).toBe(403)
      expect(await current.response?.json()).toEqual({ error: FORBIDDEN_MESSAGE })
    })

    it('gives an admin and their store', async () => {
      const admin = await addTestUserAsync(store, USER_A, { isAdmin: true })
      loginAs(authMock, USER_A)

      const current = await requireAdminAsync()

      expect(current.response).toBeUndefined()
      expect(current.user).toEqual(admin)
      expect(current.store).toBeDefined()
      expect(storeForUser).toHaveBeenCalledWith(admin.id)
    })
  })

  describe('isAllowedSignInAsync', () => {
    it('allows an active user', async () => {
      await addTestUserAsync(store, USER_A)

      expect(await isAllowedSignInAsync(USER_A)).toBe(true)
    })

    it('refuses an unknown email', async () => {
      expect(await isAllowedSignInAsync(USER_B)).toBe(false)
    })

    it('refuses a disabled user', async () => {
      await addTestUserAsync(store, USER_A, { disabled: true })

      expect(await isAllowedSignInAsync(USER_A)).toBe(false)
    })

    it.each(['', undefined, null])('refuses %j', async email => {
      expect(await isAllowedSignInAsync(email)).toBe(false)
    })
  })
})
