// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { useMemoryMongoStore } from './helpers/memoryMongo'
import { USER_A, addTestUserAsync } from './helpers/testUsers'
import { DRIVE_NOT_CONNECTED } from '../lib/driveBucket'
import type { AppStore, AppUser, UserStore } from '../lib/store/types'

const FOLDER = 'application/vnd.google-apps.folder'

type FakeItem = { id: string; name: string; parent: string }

const { store, storeForUser, configMock, drive } = vi.hoisted(() => ({
  store: {} as AppStore,
  storeForUser: vi.fn<(userId: string) => UserStore>(),
  configMock: { database: {} as { googleUsersFolder?: { folderId: string } } },
  drive: {
    items: [] as { id: string; name: string; parent: string }[],
    listMock: vi.fn(),
    createMock: vi.fn(),
    tokenMock: vi.fn(),
  },
}))

vi.mock('@/app/lib/store', () => ({ store, storeForUser }))
vi.mock('@/app/lib/config', () => ({ config: configMock }))
vi.mock('@/app/lib/driveClient', () => ({
  getDriveClient: () => ({ files: { list: drive.listMock } }),
  getUserDriveClient: (refreshToken: string) => {
    drive.tokenMock(refreshToken)
    return { files: { create: drive.createMock } }
  },
}))

import {
  DriveNotConnectedError, USERS_FOLDER_NOT_SET, UsersFolderNotSetError, USER_FOLDER_NAMES,
  ensureUserFoldersAsync, requireUserFoldersAsync,
} from '../lib/userFolders'

const USERS_ROOT = 'users-root'
const BUCKET = { email: 'bucket@example.com', refreshToken: 'bucket-token' }

function seed(...items: FakeItem[]) {
  drive.items.push(...items)
}

function seedFullTree(email: string) {
  seed(
    { id: 'email-folder', name: email, parent: USERS_ROOT },
    { id: 'listening-1', name: USER_FOLDER_NAMES.listening, parent: 'email-folder' },
    { id: 'vocabulary-1', name: USER_FOLDER_NAMES.vocabulary, parent: 'email-folder' },
    { id: 'bin-1', name: USER_FOLDER_NAMES.bin, parent: 'email-folder' },
  )
}

const created = () =>
  drive.createMock.mock.calls.map(([args]) => ({ name: args.requestBody.name, parent: args.requestBody.parents[0] }))

describe('userFolders', () => {
  useMemoryMongoStore(store, storeForUser)

  let user: AppUser

  beforeEach(async () => {
    drive.items.length = 0
    drive.listMock.mockReset()
    drive.createMock.mockReset()
    drive.tokenMock.mockReset()
    drive.listMock.mockImplementation(async ({ q }: { q: string }) => {
      const parent = q.match(/'([^']+)' in parents/)![1]
      return {
        data: { files: drive.items.filter(item => item.parent === parent).map(item => ({ id: item.id, name: item.name, mimeType: FOLDER })) },
      }
    })
    let next = 0
    drive.createMock.mockImplementation(async ({ requestBody }: { requestBody: { name: string; parents: string[] } }) => {
      const id = `made-${++next}`
      drive.items.push({ id, name: requestBody.name, parent: requestBody.parents[0] })
      return { data: { id, name: requestBody.name } }
    })
    configMock.database = { googleUsersFolder: { folderId: USERS_ROOT } }
    await store.settings.setDriveBucketAsync(BUCKET)
    user = await addTestUserAsync(store, USER_A)
  })

  describe('ensureUserFoldersAsync', () => {
    it('finds the existing folders and makes nothing, also without a bucket', async () => {
      seedFullTree(USER_A)
      const noBucket = vi.spyOn(store.settings, 'getDriveBucketAsync').mockResolvedValue(null)

      const folders = await ensureUserFoldersAsync(user)

      expect(folders).toEqual({ usersRoot: USERS_ROOT, root: 'email-folder', listening: 'listening-1', vocabulary: 'vocabulary-1', bin: 'bin-1' })
      expect(drive.createMock).not.toHaveBeenCalled()
      expect(drive.tokenMock).not.toHaveBeenCalled()
      noBucket.mockRestore()
    })

    it('makes the missing folders, also the email folder, with the bucket token', async () => {
      const folders = await ensureUserFoldersAsync(user)

      expect(drive.tokenMock).toHaveBeenCalledWith(BUCKET.refreshToken)
      expect(created()).toEqual([
        { name: USER_A, parent: USERS_ROOT },
        { name: USER_FOLDER_NAMES.listening, parent: folders.root },
        { name: USER_FOLDER_NAMES.vocabulary, parent: folders.root },
        { name: USER_FOLDER_NAMES.bin, parent: folders.root },
      ])
      expect(drive.createMock.mock.calls.every(([args]) => args.requestBody.mimeType === FOLDER && args.supportsAllDrives === true)).toBe(true)
      expect(new Set([folders.root, folders.listening, folders.vocabulary, folders.bin]).size).toBe(4)
      expect(folders.usersRoot).toBe(USERS_ROOT)
    })

    it('makes only what is missing under an existing email folder', async () => {
      seed(
        { id: 'email-folder', name: USER_A, parent: USERS_ROOT },
        { id: 'listening-1', name: USER_FOLDER_NAMES.listening, parent: 'email-folder' },
      )

      const folders = await ensureUserFoldersAsync(user)

      expect(created()).toEqual([
        { name: USER_FOLDER_NAMES.vocabulary, parent: 'email-folder' },
        { name: USER_FOLDER_NAMES.bin, parent: 'email-folder' },
      ])
      expect(folders.root).toBe('email-folder')
      expect(folders.listening).toBe('listening-1')
    })

    it('does not mistake another user\'s folder or a differently named one for the email folder', async () => {
      seed({ id: 'other-folder', name: 'bob@example.com', parent: USERS_ROOT }, { id: 'near-folder', name: `${USER_A}.old`, parent: USERS_ROOT })

      const folders = await ensureUserFoldersAsync(user)

      expect(folders.root).not.toBe('other-folder')
      expect(folders.root).not.toBe('near-folder')
      expect(created()[0]).toEqual({ name: USER_A, parent: USERS_ROOT })
    })

    it('saves the ids on the user', async () => {
      const folders = await ensureUserFoldersAsync(user)

      expect((await store.users.getByIdAsync(user.id))?.driveFolders).toEqual(folders)
    })

    it('makes no Drive call at all for a user who already has all the ids', async () => {
      const saved = { usersRoot: USERS_ROOT, root: 'r', listening: 'l', vocabulary: 'v', bin: 'b' }
      await store.users.setDriveFoldersAsync(user.id, saved)
      const withFolders = (await store.users.getByIdAsync(user.id))!

      expect(await ensureUserFoldersAsync(withFolders)).toEqual(saved)

      expect(drive.listMock).not.toHaveBeenCalled()
      expect(drive.createMock).not.toHaveBeenCalled()
      expect(drive.tokenMock).not.toHaveBeenCalled()
    })

    it('makes no Drive call on a second call with the saved user', async () => {
      const first = await ensureUserFoldersAsync(user)
      drive.listMock.mockClear()
      drive.createMock.mockClear()

      expect(await ensureUserFoldersAsync((await store.users.getByIdAsync(user.id))!)).toEqual(first)

      expect(drive.listMock).not.toHaveBeenCalled()
      expect(drive.createMock).not.toHaveBeenCalled()
    })

    it('lets calls at the same time share one lookup, so the missing folders are made only once', async () => {
      const results = await Promise.all([ensureUserFoldersAsync(user), ensureUserFoldersAsync(user), ensureUserFoldersAsync(user)])

      expect(created()).toEqual([
        { name: USER_A, parent: USERS_ROOT },
        { name: USER_FOLDER_NAMES.listening, parent: results[0].root },
        { name: USER_FOLDER_NAMES.vocabulary, parent: results[0].root },
        { name: USER_FOLDER_NAMES.bin, parent: results[0].root },
      ])
      expect(results[1]).toEqual(results[0])
      expect(results[2]).toEqual(results[0])
    })

    it('starts a new lookup after a shared one failed', async () => {
      const noBucket = vi.spyOn(store.settings, 'getDriveBucketAsync').mockResolvedValue(null)
      const failed = await Promise.allSettled([ensureUserFoldersAsync(user), ensureUserFoldersAsync(user)])
      noBucket.mockRestore()

      expect(failed.map(r => r.status)).toEqual(['rejected', 'rejected'])
      const folders = await ensureUserFoldersAsync(user)
      expect(folders.usersRoot).toBe(USERS_ROOT)
      expect(created()).toHaveLength(4)
    })

    it('looks the folders up again when the users folder in the config changed, and saves the new ids', async () => {
      await store.users.setDriveFoldersAsync(user.id, { usersRoot: 'old-users-root', root: 'old-r', listening: 'old-l', vocabulary: 'old-v', bin: 'old-b' })
      seedFullTree(USER_A)

      const folders = await ensureUserFoldersAsync((await store.users.getByIdAsync(user.id))!)

      const expected = { usersRoot: USERS_ROOT, root: 'email-folder', listening: 'listening-1', vocabulary: 'vocabulary-1', bin: 'bin-1' }
      expect(folders).toEqual(expected)
      expect(drive.createMock).not.toHaveBeenCalled()
      expect((await store.users.getByIdAsync(user.id))?.driveFolders).toEqual(expected)
    })

    it('does not reuse a single old id when the users folder changed', async () => {
      await store.users.setDriveFoldersAsync(user.id, { usersRoot: 'old-users-root', root: 'old-r', listening: 'old-l', vocabulary: 'old-v', bin: 'old-b' })
      seed({ id: 'email-folder', name: USER_A, parent: USERS_ROOT })

      const folders = await ensureUserFoldersAsync((await store.users.getByIdAsync(user.id))!)

      expect(folders.root).toBe('email-folder')
      expect(Object.values(folders)).not.toEqual(expect.arrayContaining(['old-l']))
      expect(created()).toEqual([
        { name: USER_FOLDER_NAMES.listening, parent: 'email-folder' },
        { name: USER_FOLDER_NAMES.vocabulary, parent: 'email-folder' },
        { name: USER_FOLDER_NAMES.bin, parent: 'email-folder' },
      ])
    })

    it('looks the folders up again for ids saved without the users folder they belong to', async () => {
      await store.users.setDriveFoldersAsync(user.id, { root: 'old-r', listening: 'old-l', vocabulary: 'old-v', bin: 'old-b' })
      seedFullTree(USER_A)

      const folders = await ensureUserFoldersAsync((await store.users.getByIdAsync(user.id))!)

      expect(folders).toEqual({ usersRoot: USERS_ROOT, root: 'email-folder', listening: 'listening-1', vocabulary: 'vocabulary-1', bin: 'bin-1' })
      expect(drive.listMock).toHaveBeenCalled()
    })

    it('throws DriveNotConnectedError when something is missing and there is no bucket', async () => {
      const noBucket = vi.spyOn(store.settings, 'getDriveBucketAsync').mockResolvedValue(null)

      await expect(ensureUserFoldersAsync(user)).rejects.toBeInstanceOf(DriveNotConnectedError)

      expect(drive.createMock).not.toHaveBeenCalled()
      expect((await store.users.getByIdAsync(user.id))?.driveFolders).toBeUndefined()
      noBucket.mockRestore()
    })

    it('throws UsersFolderNotSetError without a users folder in the config', async () => {
      configMock.database = {}

      await expect(ensureUserFoldersAsync(user)).rejects.toBeInstanceOf(UsersFolderNotSetError)

      expect(drive.listMock).not.toHaveBeenCalled()
      expect(drive.createMock).not.toHaveBeenCalled()
    })
  })

  describe('requireUserFoldersAsync', () => {
    it('answers the folders', async () => {
      seedFullTree(USER_A)

      expect(await requireUserFoldersAsync(user)).toEqual({
        folders: { usersRoot: USERS_ROOT, root: 'email-folder', listening: 'listening-1', vocabulary: 'vocabulary-1', bin: 'bin-1' },
      })
    })

    it('maps a missing bucket to 503', async () => {
      const noBucket = vi.spyOn(store.settings, 'getDriveBucketAsync').mockResolvedValue(null)

      const result = await requireUserFoldersAsync(user)

      expect('response' in result && result.response.status).toBe(503)
      expect('response' in result && (await result.response.json())).toEqual({ error: DRIVE_NOT_CONNECTED })
      noBucket.mockRestore()
    })

    it('maps a missing users folder to 501', async () => {
      configMock.database = {}

      const result = await requireUserFoldersAsync(user)

      expect('response' in result && result.response.status).toBe(501)
      expect('response' in result && (await result.response.json())).toEqual({ error: USERS_FOLDER_NOT_SET })
    })

    it('maps invalid_grant to 503', async () => {
      drive.createMock.mockRejectedValue({ response: { data: { error: 'invalid_grant' } } })

      const result = await requireUserFoldersAsync(user)

      expect('response' in result && result.response.status).toBe(503)
      expect('response' in result && (await result.response.json())).toEqual({ error: DRIVE_NOT_CONNECTED })
    })

    it('maps any other error to 500 and logs it', async () => {
      const log = vi.spyOn(console, 'error').mockImplementation(() => {})
      drive.listMock.mockRejectedValue(new Error('boom'))

      const result = await requireUserFoldersAsync(user)

      expect('response' in result && result.response.status).toBe(500)
      expect('response' in result && (await result.response.json())).toEqual({ error: 'Kon je Drive-mappen niet laden.' })
      expect(log).toHaveBeenCalledWith(expect.stringContaining('[userFolders]'), expect.anything())
      log.mockRestore()
    })
  })
})
