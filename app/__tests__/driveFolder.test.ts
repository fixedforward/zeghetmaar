// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from 'vitest'

const filesGetMock = vi.fn()

vi.mock('../lib/driveClient', () => ({
  getDriveClient: () => ({ files: { get: filesGetMock } }),
}))

import { isInsideFolderAsync } from '../lib/driveFolder'

const parentsOf = (tree: Record<string, string[] | undefined>) =>
  filesGetMock.mockImplementation(({ fileId }: { fileId: string }) => Promise.resolve({ data: { parents: tree[fileId] } }))

beforeEach(() => {
  vi.resetAllMocks()
})

describe('isInsideFolderAsync', () => {
  it('is true for the root itself, without asking Drive', async () => {
    expect(await isInsideFolderAsync('root', 'root')).toBe(true)
    expect(filesGetMock).not.toHaveBeenCalled()
  })

  it('is true for a direct child, asking Drive for its parents as shared-drive aware', async () => {
    parentsOf({ file: ['root'] })

    expect(await isInsideFolderAsync('file', 'root')).toBe(true)
    expect(filesGetMock).toHaveBeenCalledWith({ fileId: 'file', fields: 'parents', supportsAllDrives: true })
  })

  it('is true 3 levels deep', async () => {
    parentsOf({ file: ['topic'], topic: ['sub'], sub: ['root'] })

    expect(await isInsideFolderAsync('file', 'root')).toBe(true)
  })

  it('is false for a file outside the root', async () => {
    parentsOf({ file: ['topic'], topic: ['other-root'], 'other-root': [] })

    expect(await isInsideFolderAsync('file', 'root')).toBe(false)
  })

  it('is false when Drive returns no parents', async () => {
    parentsOf({ file: undefined })

    expect(await isInsideFolderAsync('file', 'root')).toBe(false)
  })

  it('is false, not an error, when Drive answers 404', async () => {
    filesGetMock.mockRejectedValue(Object.assign(new Error('File not found'), { code: 404, response: { status: 404 } }))

    expect(await isInsideFolderAsync('file', 'root')).toBe(false)
  })

  it('throws on any other Drive error', async () => {
    filesGetMock.mockRejectedValue(Object.assign(new Error('Backend error'), { code: 500, response: { status: 500 } }))

    await expect(isInsideFolderAsync('file', 'root')).rejects.toThrow('Backend error')
  })

  it('looks at most 8 levels up', async () => {
    const chain = (depth: number) => Object.fromEntries(
      Array.from({ length: depth }, (_, i) => [`n${i}`, [i === depth - 1 ? 'root' : `n${i + 1}`]]),
    )

    parentsOf(chain(8))
    expect(await isInsideFolderAsync('n0', 'root')).toBe(true)

    filesGetMock.mockReset()
    parentsOf(chain(9))
    expect(await isInsideFolderAsync('n0', 'root')).toBe(false)
    expect(filesGetMock.mock.calls.length).toBeLessThanOrEqual(8)
  })
})
