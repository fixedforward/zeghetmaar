import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { renderHook, waitFor } from '@testing-library/react'
import { useLastVideo } from '../hooks/useLastVideo'
import { createPreferencesServer } from './helpers/preferencesServer'
import type { UserPreferences } from '../lib/store/types'

vi.mock('next-auth/react', () => ({ useSession: () => ({ status: 'authenticated', data: { user: { email: 'ann@example.com' } } }) }))

const video = { folderId: 'f1', fileId: 'v1', name: 'Les 3.mp4' }

function renderLastVideo(preferences: UserPreferences = {}) {
  return renderHook(() => useLastVideo(), { wrapper: createPreferencesServer(preferences).wrapper })
}

describe('useLastVideo', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('returns the video saved on the server', async () => {
    const { result } = renderLastVideo({ lastVideo: video })

    await waitFor(() => expect(result.current).toEqual(video))
  })

  it('returns null when nothing was saved', async () => {
    const { result } = renderLastVideo()
    await waitFor(() => expect(result.current).toBeNull())
  })

  it('returns null for a broken or incomplete saved value', async () => {
    const { result } = renderLastVideo({ lastVideo: { folderId: 'f1' } as never })
    await waitFor(() => expect(result.current).toBeNull())
  })
})
