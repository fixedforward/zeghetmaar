// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from 'vitest'

const filesGetMock = vi.fn()
const filesListMock = vi.fn()

vi.mock('../lib/driveClient', () => ({
  getDriveClient: () => ({ files: { get: filesGetMock, list: filesListMock } }),
}))

import { FOLDER_MIME, getFolderUsageBytesAsync, isInsideFolderAsync } from '../lib/driveFolder'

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

describe('getFolderUsageBytesAsync', () => {
  type Listed = { id: string; mimeType?: string; size?: string }
  const listing = (pages: Record<string, Listed[][]>) => {
    filesListMock.mockImplementation(({ q, pageToken }: { q: string; pageToken?: string }) => {
      const folderId = q.match(/^'([^']+)' in parents/)![1]
      const index = pageToken ? Number(pageToken) : 0
      const files = pages[folderId]?.[index] ?? []
      return Promise.resolve({ data: { files, nextPageToken: index + 1 < (pages[folderId]?.length ?? 0) ? String(index + 1) : undefined } })
    })
  }

  it('adds up the sizes of the files in the folder and its subfolders', async () => {
    listing({
      root: [[{ id: 'a', size: '100' }, { id: 'sub', mimeType: FOLDER_MIME }]],
      sub: [[{ id: 'b', size: '50' }, { id: 'deep', mimeType: FOLDER_MIME }]],
      deep: [[{ id: 'c', size: '7' }]],
    })

    expect(await getFolderUsageBytesAsync('root', [])).toBe(157)
  })

  it('skips the given folders without listing them', async () => {
    listing({
      root: [[{ id: 'a', size: '100' }, { id: 'bin', mimeType: FOLDER_MIME }]],
      bin: [[{ id: 'x', size: '999' }]],
    })

    expect(await getFolderUsageBytesAsync('root', ['bin'])).toBe(100)
    expect(filesListMock.mock.calls.some(([args]) => args.q.startsWith("'bin'"))).toBe(false)
  })

  it('counts a file without a size, like a Google Doc, as 0', async () => {
    listing({ root: [[{ id: 'doc', mimeType: 'application/vnd.google-apps.document' }, { id: 'a', size: '10' }]] })

    expect(await getFolderUsageBytesAsync('root', [])).toBe(10)
  })

  it('follows nextPageToken', async () => {
    listing({ root: [[{ id: 'a', size: '1' }], [{ id: 'b', size: '2' }], [{ id: 'c', size: '4' }]] })

    expect(await getFolderUsageBytesAsync('root', [])).toBe(7)
    expect(filesListMock).toHaveBeenCalledTimes(3)
  })

  it('is 0 for an empty folder', async () => {
    listing({})

    expect(await getFolderUsageBytesAsync('root', [])).toBe(0)
  })
})
