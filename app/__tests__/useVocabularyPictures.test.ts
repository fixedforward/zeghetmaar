import { describe, it, expect, vi, beforeEach } from 'vitest'
import { renderHook, act, waitFor } from '@testing-library/react'
import { useVocabularyPictures } from '../hooks/useVocabularyPictures'

const ok = (data: unknown) => ({ ok: true, json: () => Promise.resolve(data) } as Response)

const topics = [{ name: 'Keuken', pictures: [] }]

function fakeFetch() {
  global.fetch = vi.fn((url: string) =>
    Promise.resolve(url === '/api/vocabulary/folder' ? ok({ url: 'https://drive.google.com/drive/folders/v1' }) : ok(topics))) as unknown as typeof fetch
}

const calledUrls = () => vi.mocked(fetch).mock.calls.map(([url]) => url)

describe('useVocabularyPictures', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    fakeFetch()
  })

  it('loads the folder link for an admin and exposes it', async () => {
    const { result } = renderHook(() => useVocabularyPictures(true))

    act(() => result.current.loadTopics())

    await waitFor(() => expect(result.current.folderUrl).toBe('https://drive.google.com/drive/folders/v1'))
    expect(result.current.topics).toEqual(topics)
  })

  it('loads the topics but never asks for the folder link when not an admin', async () => {
    const { result } = renderHook(() => useVocabularyPictures(false))

    act(() => result.current.loadTopics())

    await waitFor(() => expect(result.current.topics).toEqual(topics))
    expect(calledUrls()).toEqual(['/api/vocabulary'])
    expect(result.current.folderUrl).toBeNull()
  })
})
