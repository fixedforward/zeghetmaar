import { describe, it, expect, beforeEach } from 'vitest'
import { renderHook, act } from '@testing-library/react'
import { TAB_GROUPS } from '../config/tabs'
import { normalizeTabOrder, TAB_ORDER_STORAGE_KEY, useTabOrder } from '../hooks/useTabOrder'

const tabsOf = (result: { current: ReturnType<typeof useTabOrder> }, id: string) => result.current.groups.find(g => g.id === id)!.tabs

describe('useTabOrder', () => {
  beforeEach(() => localStorage.clear())

  it('starts in the default order', () => {
    const { result } = renderHook(() => useTabOrder())

    expect(result.current.groups).toEqual(TAB_GROUPS)
  })

  it('moves a tab up and down inside its group and remembers it', () => {
    const { result } = renderHook(() => useTabOrder())

    act(() => result.current.moveUp('cloze'))
    expect(tabsOf(result, 'oefenen').slice(0, 2)).toEqual(['cloze', 'quiz'])

    act(() => result.current.moveDown('herschrijver'))
    expect(tabsOf(result, 'hulpmiddelen')).toEqual(['vertaler', 'herschrijver', 'links'])

    const { result: reloaded } = renderHook(() => useTabOrder())
    expect(tabsOf(reloaded, 'oefenen').slice(0, 2)).toEqual(['cloze', 'quiz'])
    expect(tabsOf(reloaded, 'hulpmiddelen')).toEqual(['vertaler', 'herschrijver', 'links'])
  })

  it('does nothing at the top or bottom of a group', () => {
    const { result } = renderHook(() => useTabOrder())

    act(() => result.current.moveUp('quiz'))
    act(() => result.current.moveDown('links'))

    expect(result.current.groups).toEqual(TAB_GROUPS)
    expect(localStorage.getItem(TAB_ORDER_STORAGE_KEY)).toBeNull()
  })

  it('ignores a corrupt saved order', () => {
    localStorage.setItem(TAB_ORDER_STORAGE_KEY, '{oops')
    const { result } = renderHook(() => useTabOrder())

    expect(result.current.groups).toEqual(TAB_GROUPS)
  })
})

describe('normalizeTabOrder', () => {
  it('drops unknown and double tabs and adds missing ones at their default place', () => {
    const order = normalizeTabOrder(['links', 'bestaatniet', 'links', 'quiz'])

    expect(order.slice(0, 2)).toEqual(['links', 'quiz'])
    expect([...order].sort()).toEqual(TAB_GROUPS.flatMap(g => g.tabs).sort())
  })

  it('falls back to the default order for something that is not a list', () => {
    expect(normalizeTabOrder({ order: [] })).toEqual(TAB_GROUPS.flatMap(g => g.tabs))
  })
})
