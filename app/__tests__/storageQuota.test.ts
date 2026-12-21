// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from 'vitest'

const { usageMock } = vi.hoisted(() => ({ usageMock: vi.fn() }))

vi.mock('../lib/driveFolder', () => ({ getFolderUsageBytesAsync: usageMock }))

import { STORAGE_FULL, STORAGE_LIMIT_BYTES, storageFullResponseAsync } from '../lib/storageQuota'
import { TEST_USER } from './helpers/currentUserMock'

const FOLDERS = { root: 'root-a', listening: 'listen-a', vocabulary: 'vocab-a', bin: 'bin-a' }

beforeEach(() => {
  vi.resetAllMocks()
})

describe('storageFullResponseAsync', () => {
  it('is 3 GB per user', () => {
    expect(STORAGE_LIMIT_BYTES).toBe(3 * 1024 ** 3)
  })

  it('is null while the usage plus the new file stays under the limit', async () => {
    usageMock.mockResolvedValue(STORAGE_LIMIT_BYTES - 1000)

    expect(await storageFullResponseAsync(TEST_USER, FOLDERS, 1000)).toBeNull()
  })

  it('answers 413 with STORAGE_FULL when the usage plus the new file is over the limit', async () => {
    usageMock.mockResolvedValue(STORAGE_LIMIT_BYTES - 1000)

    const res = await storageFullResponseAsync(TEST_USER, FOLDERS, 1001)

    expect(res?.status).toBe(413)
    expect(await res?.json()).toEqual({ error: STORAGE_FULL })
  })

  it('answers 413 when the folder is already over the limit', async () => {
    usageMock.mockResolvedValue(STORAGE_LIMIT_BYTES + 1)

    expect((await storageFullResponseAsync(TEST_USER, FOLDERS, 0))?.status).toBe(413)
  })

  it('never limits the admin and does not measure the admin\'s folder', async () => {
    usageMock.mockResolvedValue(STORAGE_LIMIT_BYTES + 1)

    expect(await storageFullResponseAsync({ ...TEST_USER, isAdmin: true }, FOLDERS, 1000)).toBeNull()
    expect(usageMock).not.toHaveBeenCalled()
  })

  it('measures the root folder of the user and leaves the Afvalbak out', async () => {
    usageMock.mockResolvedValue(0)

    await storageFullResponseAsync(TEST_USER, FOLDERS, 10)

    expect(usageMock).toHaveBeenCalledWith('root-a', ['bin-a'])
  })
})
