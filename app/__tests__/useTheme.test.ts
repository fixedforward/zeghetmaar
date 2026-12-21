import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { renderHook, act, waitFor } from '@testing-library/react'
import { useTheme } from '../hooks/useTheme'
import { createPreferencesServer } from './helpers/preferencesServer'
import type { UserPreferences } from '../lib/store/types'

vi.mock('next-auth/react', () => ({ useSession: () => ({ status: 'authenticated', data: { user: { email: 'ann@example.com' } } }) }))

const isDark = () => document.documentElement.classList.contains('dark')

function renderTheme(preferences: UserPreferences = {}) {
  const server = createPreferencesServer(preferences)
  return { ...renderHook(() => useTheme(), { wrapper: server.wrapper }), puts: server.puts }
}

describe('useTheme', () => {
  beforeEach(() => {
    localStorage.clear()
    document.documentElement.classList.remove('dark')
    window.matchMedia = vi.fn().mockReturnValue({ matches: false })
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('starts with systeem, or the choice saved on the server', async () => {
    expect(renderTheme().result.current.theme).toBe('systeem')

    const { result } = renderTheme({ theme: 'donker' })
    await waitFor(() => expect(result.current.theme).toBe('donker'))
  })

  it('ignores a saved value that is not a choice', async () => {
    const { result } = renderTheme({ theme: 'paars' as never })
    await act(async () => {})

    expect(result.current.theme).toBe('systeem')
  })

  it('setTheme saves the choice, keeps a copy for the first paint and switches the page right away', async () => {
    const { result, puts } = renderTheme()

    act(() => result.current.setTheme('donker'))
    expect(result.current.theme).toBe('donker')
    expect(localStorage.getItem('theme')).toBe('donker')
    expect(isDark()).toBe(true)
    await waitFor(() => expect(puts()).toEqual([{ theme: 'donker' }]))

    act(() => result.current.setTheme('systeem'))
    expect(isDark()).toBe(false)
  })
})
