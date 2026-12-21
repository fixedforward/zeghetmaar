import type { ReactNode } from 'react'
import { vi } from 'vitest'
import { PreferencesProvider } from '../../hooks/usePreferences'
import type { UserPreferences } from '../../lib/store/types'

export interface PreferencesServer {
  wrapper: (props: { children: ReactNode }) => ReactNode
  fetchMock: ReturnType<typeof vi.fn>
  server: UserPreferences
  puts: () => UserPreferences[]
}

// Fakes /api/me/preferences with the given server-side preferences: GET returns them, PUT merges and returns the result.
export function createPreferencesServer(initial: UserPreferences = {}): PreferencesServer {
  const server: UserPreferences = { ...initial }
  const fetchMock = vi.fn(async (_url: string, init?: RequestInit) => {
    if (init?.method === 'PUT') Object.assign(server, JSON.parse(String(init.body)))
    return new Response(JSON.stringify({ preferences: server }), { status: 200 })
  })
  vi.stubGlobal('fetch', fetchMock)
  const wrapper = ({ children }: { children: ReactNode }) => <PreferencesProvider>{children}</PreferencesProvider>
  const puts = () =>
    fetchMock.mock.calls
      .filter(([, init]) => init?.method === 'PUT')
      .map(([, init]) => JSON.parse(String(init!.body)) as UserPreferences)
  return { wrapper, fetchMock, server, puts }
}
