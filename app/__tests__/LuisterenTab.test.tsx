import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import { LuisterenTab } from '../components/LuisterenTab'
import { createPreferencesServer } from './helpers/preferencesServer'
import type { UserPreferences } from '../lib/store/types'

vi.mock('next-auth/react', () => ({ useSession: () => ({ status: 'authenticated', data: { user: { email: 'ann@example.com' } } }) }))

function renderTab(preferences: UserPreferences = {}) {
  render(
    <LuisterenTab
      isLoggedIn
      listeningTree={{ tree: null, loading: false, error: null, loadTree: vi.fn() }}
      tracker={{ practicedDates: new Set<string>(), onCheckIn: vi.fn(), onCancelCheckIn: vi.fn() }}
    />,
    { wrapper: createPreferencesServer(preferences).wrapper },
  )
}

describe('LuisterenTab', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  it('links to the player for the last video I watched', async () => {
    renderTab({ lastVideo: { folderId: 'f1', fileId: 'v1', name: 'Les 3.mp4' } })

    const link = (await screen.findByText('▶ Verder kijken: Les 3.mp4')).closest('a')
    expect(link?.getAttribute('href')).toBe('/luisteren-test?folder=f1&file=v1')
  })

  it('has no Verder kijken button before any video was watched', () => {
    renderTab()
    expect(screen.queryByText(/Verder kijken/)).toBeNull()
  })
})
