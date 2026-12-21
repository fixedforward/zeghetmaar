import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { renderHook, act, waitFor } from '@testing-library/react'
import { useVideoSize } from '../hooks/useVideoSize'
import { isVideoSize } from '../lib/videoSize'
import { createPreferencesServer } from './helpers/preferencesServer'
import type { UserPreferences } from '../lib/store/types'

vi.mock('next-auth/react', () => ({ useSession: () => ({ status: 'authenticated', data: { user: { email: 'ann@example.com' } } }) }))

function renderSize(preferences: UserPreferences = {}) {
  const server = createPreferencesServer(preferences)
  return { ...renderHook(() => useVideoSize(), { wrapper: server.wrapper }), puts: server.puts }
}

describe('useVideoSize', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('defaults to groot', async () => {
    const { result } = renderSize()
    await act(async () => {})

    expect(result.current.size).toBe('groot')
  })

  it('loads the size saved on the server', async () => {
    const { result } = renderSize({ videoSize: 'klein' })

    await waitFor(() => expect(result.current.size).toBe('klein'))
  })

  it('ignores an unknown saved value', async () => {
    const { result } = renderSize({ videoSize: 'gigantisch' as never })
    await act(async () => {})

    expect(result.current.size).toBe('groot')
  })

  it('setSize changes the size and saves it on the server, not in localStorage', async () => {
    const { result, puts } = renderSize()

    act(() => result.current.setSize('maximaal'))

    expect(result.current.size).toBe('maximaal')
    await waitFor(() => expect(puts()).toEqual([{ videoSize: 'maximaal' }]))
    expect(localStorage.getItem('luisteren-video-size')).toBeNull()
  })
})

describe('isVideoSize', () => {
  it('accepts only the known sizes', () => {
    expect(isVideoSize('middel')).toBe(true)
    expect(isVideoSize('toString')).toBe(false)
    expect(isVideoSize(null)).toBe(false)
  })
})
