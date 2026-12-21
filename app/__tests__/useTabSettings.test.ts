import { describe, it, expect, beforeEach } from 'vitest'
import { renderHook, act } from '@testing-library/react'
import { TAB_GROUPS } from '../config/tabs'
import { HIDDEN_TABS_STORAGE_KEY, normalizeTabOrder, TAB_ORDER_STORAGE_KEY, useTabSettings, visibleTabGroups } from '../hooks/useTabSettings'

const tabsOf = (result: { current: ReturnType<typeof useTabSettings> }, id: string) => result.current.groups.find(g => g.id === id)!.tabs

describe('useTabSettings', () => {
  beforeEach(() => localStorage.clear())

  it('starts in the default order', () => {
    const { result } = renderHook(() => useTabSettings())

    expect(result.current.groups).toEqual(TAB_GROUPS)
  })

  it('moves a tab up and down inside its group and remembers it', () => {
    const { result } = renderHook(() => useTabSettings())

    act(() => result.current.moveUp('afbeeldingen'))
    expect(tabsOf(result, 'oefenen').slice(0, 2)).toEqual(['afbeeldingen', 'taaleilanden'])

    act(() => result.current.moveDown('herschrijver'))
    expect(tabsOf(result, 'hulpmiddelen')).toEqual(['vertaler', 'herschrijver', 'links'])

    const { result: reloaded } = renderHook(() => useTabSettings())
    expect(tabsOf(reloaded, 'oefenen').slice(0, 2)).toEqual(['afbeeldingen', 'taaleilanden'])
    expect(tabsOf(reloaded, 'hulpmiddelen')).toEqual(['vertaler', 'herschrijver', 'links'])
  })

  it('does nothing at the top or bottom of a group', () => {
    const { result } = renderHook(() => useTabSettings())

    act(() => result.current.moveUp('taaleilanden'))
    act(() => result.current.moveDown('links'))

    expect(result.current.groups).toEqual(TAB_GROUPS)
    expect(localStorage.getItem(TAB_ORDER_STORAGE_KEY)).toBeNull()
  })

  it('ignores a corrupt saved order', () => {
    localStorage.setItem(TAB_ORDER_STORAGE_KEY, '{oops')
    const { result } = renderHook(() => useTabSettings())

    expect(result.current.groups).toEqual(TAB_GROUPS)
  })
})

describe('hiding tabs', () => {
  beforeEach(() => localStorage.clear())

  it('hides a tab from the menu, shows it again, and remembers it', () => {
    const { result } = renderHook(() => useTabSettings())

    act(() => result.current.toggleHidden('vertaler'))
    expect(result.current.hidden.has('vertaler')).toBe(true)
    expect(result.current.visibleGroups.find(g => g.id === 'hulpmiddelen')?.tabs).toEqual(['herschrijver', 'links'])
    expect(tabsOf(result, 'hulpmiddelen')).toContain('vertaler')

    const { result: reloaded } = renderHook(() => useTabSettings())
    expect(reloaded.current.hidden.has('vertaler')).toBe(true)

    act(() => reloaded.current.toggleHidden('vertaler'))
    expect(reloaded.current.hidden.size).toBe(0)
  })

  it('keeps at least one tab in the menu', () => {
    const allButOne = TAB_GROUPS.flatMap(g => g.tabs).filter(t => t !== 'taaleilanden')
    localStorage.setItem(HIDDEN_TABS_STORAGE_KEY, JSON.stringify(allButOne))
    const { result } = renderHook(() => useTabSettings())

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
