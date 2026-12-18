import { describe, it, expect } from 'vitest'
import { ALL_TABS, TAB_GROUPS, isTab } from '../config/tabs'

describe('TAB_GROUPS', () => {
  it('holds every tab exactly once', () => {
    const grouped = TAB_GROUPS.flatMap(g => g.tabs)
    expect([...grouped].sort()).toEqual([...ALL_TABS].sort())
  })
})

describe('isTab', () => {
  it('accepts vandaag and every other tab', () => {
    expect(isTab('vandaag')).toBe(true)
    expect(ALL_TABS.every(isTab)).toBe(true)
  })

  it('rejects anything else', () => {
    expect(isTab('instellingen')).toBe(false)
  })
})
