import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { renderHook, act, waitFor } from '@testing-library/react'
import { usePreferences } from '../hooks/usePreferences'
import { createPreferencesServer } from './helpers/preferencesServer'

const { sessionMock } = vi.hoisted(() => ({ sessionMock: vi.fn() }))

vi.mock('next-auth/react', () => ({ useSession: sessionMock }))

const authenticated = () => sessionMock.mockReturnValue({ status: 'authenticated', data: { user: { email: 'ann@example.com' } } })

describe('usePreferences', () => {
  beforeEach(() => {
    localStorage.clear()
    authenticated()
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('loads the preferences once when logged in', async () => {
    const { wrapper, fetchMock } = createPreferencesServer({ theme: 'donker', videoSize: 'klein' })

    const { result, rerender } = renderHook(() => usePreferences(), { wrapper })
    await waitFor(() => expect(result.current.loaded).toBe(true))
    rerender()

    expect(result.current.preferences).toEqual({ theme: 'donker', videoSize: 'klein' })
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(fetchMock.mock.calls[0][0]).toBe('/api/me/preferences')
  })

  it('does not fetch when logged out', async () => {
    sessionMock.mockReturnValue({ status: 'unauthenticated', data: null })
    const { wrapper, fetchMock } = createPreferencesServer({ theme: 'donker' })

    const { result } = renderHook(() => usePreferences(), { wrapper })
    await act(async () => {})

    expect(fetchMock).not.toHaveBeenCalled()
    expect(result.current).toMatchObject({ preferences: {}, loaded: false })
  })

  it('setPreference updates at once and sends a PUT with just that key', async () => {
    const { wrapper, puts } = createPreferencesServer({ theme: 'licht' })
    const { result } = renderHook(() => usePreferences(), { wrapper })
    await waitFor(() => expect(result.current.loaded).toBe(true))

    act(() => result.current.setPreference('videoSize', 'maximaal'))

    expect(result.current.preferences).toEqual({ theme: 'licht', videoSize: 'maximaal' })
    await waitFor(() => expect(puts()).toEqual([{ videoSize: 'maximaal' }]))
  })

  it('keeps the new value on screen when the PUT fails and logs it', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    const { wrapper, fetchMock } = createPreferencesServer({})
    const { result } = renderHook(() => usePreferences(), { wrapper })
    await waitFor(() => expect(result.current.loaded).toBe(true))
    fetchMock.mockRejectedValueOnce(new Error('offline'))

    act(() => result.current.setPreference('videoSize', 'klein'))

    await waitFor(() => expect(error).toHaveBeenCalledWith(expect.stringContaining('[usePreferences]'), expect.anything()))
    expect(result.current.preferences.videoSize).toBe('klein')
    error.mockRestore()
  })

  it('copies the localStorage values once when the server has none', async () => {
    localStorage.setItem('theme', 'donker')
    localStorage.setItem('tab-order', JSON.stringify(['links', 'taaleilanden']))
    localStorage.setItem('tab-hidden', JSON.stringify(['vertaler']))
    localStorage.setItem('luisteren-video-size', 'klein')
    localStorage.setItem('luisteren-last-video', JSON.stringify({ folderId: 'f1', fileId: 'v1', name: 'Les 3.mp4' }))
    localStorage.setItem('taaleilanden-practice-size', '20')
    localStorage.setItem('afbeeldingen-practice-size', '3')
    const { wrapper, puts } = createPreferencesServer({})
    const copied = {
      theme: 'donker',
      tabOrder: ['links', 'taaleilanden'],
      hiddenTabs: ['vertaler'],
      videoSize: 'klein',
      lastVideo: { folderId: 'f1', fileId: 'v1', name: 'Les 3.mp4' },
      islandPracticeSize: 20,
      picturePracticeSize: 3,
    }

    const { result } = renderHook(() => usePreferences(), { wrapper })
    await waitFor(() => expect(result.current.loaded).toBe(true))

    expect(puts()).toEqual([copied])
    expect(result.current.preferences).toEqual(copied)
  })

  it('copies "Infinity" in localStorage as 0 for a practice size', async () => {
    localStorage.setItem('taaleilanden-practice-size', 'Infinity')
    localStorage.setItem('afbeeldingen-practice-size', 'Infinity')
    const { wrapper, puts } = createPreferencesServer({})

    const { result } = renderHook(() => usePreferences(), { wrapper })
    await waitFor(() => expect(result.current.loaded).toBe(true))

    expect(puts()).toEqual([{ islandPracticeSize: 0, picturePracticeSize: 0 }])
  })

  it('leaves out localStorage values that are not valid when copying', async () => {
    localStorage.setItem('theme', 'paars')
    localStorage.setItem('luisteren-video-size', 'klein')
    localStorage.setItem('tab-order', '{oops')
    const { wrapper, puts } = createPreferencesServer({})

    const { result } = renderHook(() => usePreferences(), { wrapper })
    await waitFor(() => expect(result.current.loaded).toBe(true))

    expect(puts()).toEqual([{ videoSize: 'klein' }])
  })

  it('does not copy anything when there is nothing in localStorage', async () => {
    const { wrapper, puts } = createPreferencesServer({})

    const { result } = renderHook(() => usePreferences(), { wrapper })
    await waitFor(() => expect(result.current.loaded).toBe(true))

    expect(puts()).toEqual([])
    expect(result.current.preferences).toEqual({})
  })

  it('does not copy when the server already has preferences', async () => {
    localStorage.setItem('luisteren-video-size', 'klein')
    const { wrapper, puts } = createPreferencesServer({ theme: 'licht' })

    const { result } = renderHook(() => usePreferences(), { wrapper })
    await waitFor(() => expect(result.current.loaded).toBe(true))

    expect(puts()).toEqual([])
    expect(result.current.preferences).toEqual({ theme: 'licht' })
  })

  it('writes the localStorage copy of the theme, and no other key', async () => {
    const { wrapper } = createPreferencesServer({ videoSize: 'klein' })
    const { result } = renderHook(() => usePreferences(), { wrapper })
    await waitFor(() => expect(result.current.loaded).toBe(true))

    act(() => result.current.setPreference('theme', 'donker'))
    expect(localStorage.getItem('theme')).toBe('donker')

    act(() => result.current.setPreference('videoSize', 'middel'))
    expect(localStorage.getItem('luisteren-video-size')).toBeNull()
  })

  it('writes the localStorage copy of a theme that comes from the server', async () => {
    const { wrapper } = createPreferencesServer({ theme: 'donker' })
    const { result } = renderHook(() => usePreferences(), { wrapper })
    await waitFor(() => expect(result.current.loaded).toBe(true))

    expect(localStorage.getItem('theme')).toBe('donker')
  })

  it('forgets the preferences at logout and does not bring an old change back at the next login', async () => {
    const { wrapper, server } = createPreferencesServer({ videoSize: 'klein' })
    const { result, rerender } = renderHook(() => usePreferences(), { wrapper })
    await waitFor(() => expect(result.current.loaded).toBe(true))
    act(() => result.current.setPreference('videoSize', 'groot'))

    sessionMock.mockReturnValue({ status: 'unauthenticated', data: null })
    rerender()
    expect(result.current).toMatchObject({ preferences: {}, loaded: false })

    server.videoSize = 'middel'
    authenticated()
    rerender()
    await waitFor(() => expect(result.current.loaded).toBe(true))
    expect(result.current.preferences.videoSize).toBe('middel')
  })

  it('without a provider gives empty preferences and a setter that does nothing', () => {
    const { result } = renderHook(() => usePreferences())

    expect(result.current.preferences).toEqual({})
    expect(result.current.loaded).toBe(false)
    expect(() => result.current.setPreference('theme', 'donker')).not.toThrow()
    expect(localStorage.getItem('theme')).toBeNull()
  })
})
