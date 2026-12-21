import { describe, it, expect, vi, beforeEach } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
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

  it('opens the upload form with the folders of the tree behind + Video toevoegen', () => {
    render(
      <LuisterenTab
        isLoggedIn
        listeningTree={{
          tree: { id: 'root', name: '', files: [], folders: [{ id: 'f1', name: 'Series', files: [], folders: [] }] },
          loading: false,
          error: null,
          loadTree: vi.fn(),
        }}
        tracker={{ practicedDates: new Set<string>(), onCheckIn: vi.fn(), onCancelCheckIn: vi.fn() }}
      />,
      { wrapper: createPreferencesServer({}).wrapper },
    )
    expect(screen.queryByRole('region', { name: 'Video toevoegen' })).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: '+ Video toevoegen' }))

    expect(screen.getByRole('region', { name: 'Video toevoegen' })).toBeInTheDocument()
    expect(document.querySelector('option[value="Series"]')).not.toBeNull()
  })

  it('shows the error of + Ondertitels while the upload form is closed', async () => {
    const server = createPreferencesServer({})
    const preferencesFetch = server.fetchMock.getMockImplementation() as (url: string, init?: RequestInit) => Promise<Response>
    server.fetchMock.mockImplementation(async (url: string, init?: RequestInit) =>
      url === '/api/luisteren/subtitles'
        ? new Response(JSON.stringify({ error: 'Geen geldig .srt-bestand.' }), { status: 400 })
        : preferencesFetch(url, init))
    render(
      <LuisterenTab
        isLoggedIn
        listeningTree={{
          tree: { id: 'root', name: '', folders: [], files: [{ id: 'v1', name: 'Les 1.mp4', hasSubtitles: false }] },
          loading: false,
          error: null,
          loadTree: vi.fn(),
        }}
        tracker={{ practicedDates: new Set<string>(), onCheckIn: vi.fn(), onCancelCheckIn: vi.fn() }}
      />,
      { wrapper: server.wrapper },
    )

    fireEvent.change(screen.getByLabelText('Ondertitels voor Les 1.mp4'), { target: { files: [new File(['x'], 'les.srt')] } })

    expect(await screen.findByRole('alert')).toHaveTextContent('Geen geldig .srt-bestand.')
  })
})
