import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { renderHook, act, waitFor } from '@testing-library/react'
import { TAB_GROUPS } from '../config/tabs'
import { normalizeTabOrder, useTabSettings, visibleTabGroups } from '../hooks/useTabSettings'
import { createPreferencesServer } from './helpers/preferencesServer'
import type { UserPreferences } from '../lib/store/types'

vi.mock('next-auth/react', () => ({ useSession: () => ({ status: 'authenticated', data: { user: { email: 'ann@example.com' } } }) }))

function renderSettings(preferences: UserPreferences = {}) {
  const server = createPreferencesServer(preferences)
  return { ...renderHook(() => useTabSettings(), { wrapper: server.wrapper }), puts: server.puts }
}

const tabsOf = (result: { current: ReturnType<typeof useTabSettings> }, id: string) => result.current.groups.find(g => g.id === id)!.tabs

describe('useTabSettings', () => {
  beforeEach(() => localStorage.clear())
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('starts in the default order', async () => {
    const { result } = renderSettings()
    await act(async () => {})

    expect(result.current.groups).toEqual(TAB_GROUPS)
  })

  it('moves a tab up and down inside its group and saves it on the server', async () => {
    const { result, puts } = renderSettings()

    act(() => result.current.moveUp('afbeeldingen'))
    expect(tabsOf(result, 'oefenen').slice(0, 2)).toEqual(['afbeeldingen', 'taaleilanden'])

    act(() => result.current.moveDown('herschrijver'))
    expect(tabsOf(result, 'hulpmiddelen')).toEqual(['vertaler', 'herschrijver', 'links'])

    await waitFor(() => expect(puts()).toHaveLength(2))
    expect(puts()[1].tabOrder?.indexOf('afbeeldingen')).toBeLessThan(puts()[1].tabOrder!.indexOf('taaleilanden'))
    expect(localStorage.getItem('tab-order')).toBeNull()
  })

  it('uses the order saved on the server', async () => {
    const { result } = renderSettings({ tabOrder: ['afbeeldingen', 'taaleilanden'] })

    await waitFor(() => expect(tabsOf(result, 'oefenen').slice(0, 2)).toEqual(['afbeeldingen', 'taaleilanden']))
  })

  it('does nothing at the top or bottom of a group', async () => {
    const { result, puts } = renderSettings()
    await act(async () => {})

    act(() => result.current.moveUp('taaleilanden'))
    act(() => result.current.moveDown('links'))
    await act(async () => {})

    expect(result.current.groups).toEqual(TAB_GROUPS)
    expect(puts()).toEqual([])
  })

  it('ignores a saved order that is not a list', async () => {
    const { result } = renderSettings({ tabOrder: 'oops' as never })
    await act(async () => {})

    expect(result.current.groups).toEqual(TAB_GROUPS)
  })
})

describe('hiding tabs', () => {
  beforeEach(() => localStorage.clear())
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('hides a tab from the menu, shows it again, and saves it on the server', async () => {
    const { result, puts } = renderSettings()
    await act(async () => {})

    act(() => result.current.toggleHidden('vertaler'))
    expect(result.current.hidden.has('vertaler')).toBe(true)
    expect(result.current.visibleGroups.find(g => g.id === 'hulpmiddelen')?.tabs).toEqual(['herschrijver', 'links'])
    expect(tabsOf(result, 'hulpmiddelen')).toContain('vertaler')

    await waitFor(() => expect(puts()).toEqual([{ hiddenTabs: ['vertaler'] }]))
    expect(localStorage.getItem('tab-hidden')).toBeNull()

    act(() => result.current.toggleHidden('vertaler'))
    expect(result.current.hidden.size).toBe(0)
    await waitFor(() => expect(puts()[1]).toEqual({ hiddenTabs: [] }))
  })

  it('uses the hidden tabs saved on the server', async () => {
    const { result } = renderSettings({ hiddenTabs: ['vertaler'] })

    await waitFor(() => expect(result.current.hidden.has('vertaler')).toBe(true))
  })

  it('keeps at least one tab in the menu', async () => {
    const allButOne = TAB_GROUPS.flatMap(g => g.tabs).filter(t => t !== 'taaleilanden')
    const { result } = renderSettings({ hiddenTabs: allButOne })
    await waitFor(() => expect(result.current.hidden.size).toBe(allButOne.length))

    act(() => result.current.toggleHidden('taaleilanden'))

    expect(result.current.hidden.has('taaleilanden')).toBe(false)
    expect(result.current.visibleGroups).toEqual([{ ...TAB_GROUPS[0], tabs: ['taaleilanden'] }])
  })
})

describe('visibleTabGroups', () => {
  it('leaves out hidden tabs and groups with nothing left', () => {
    const groups = visibleTabGroups(TAB_GROUPS, new Set(['luisteren']))

    expect(groups.map(g => g.id)).toEqual(['oefenen', 'lijsten', 'hulpmiddelen'])
  })
})

describe('normalizeTabOrder', () => {
  it('drops unknown and double tabs and adds missing ones at their default place', () => {
    const order = normalizeTabOrder(['links', 'bestaatniet', 'links', 'taaleilanden'])

    expect(order.slice(0, 2)).toEqual(['links', 'taaleilanden'])
    expect([...order].sort()).toEqual(TAB_GROUPS.flatMap(g => g.tabs).sort())
  })

  it('falls back to the default order for something that is not a list', () => {
    expect(normalizeTabOrder({ order: [] })).toEqual(TAB_GROUPS.flatMap(g => g.tabs))
  })
})
