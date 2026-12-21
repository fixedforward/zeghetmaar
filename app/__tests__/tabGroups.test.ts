import { describe, it, expect } from 'vitest'
import { ALL_TABS, TAB_GROUPS, isTab, orderTabGroups } from '../config/tabs'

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

describe('orderTabGroups', () => {
  it('sorts the tabs inside each group by my order and keeps the rest in their default place', () => {
    const groups = orderTabGroups(['grammatica', 'quiz', 'links'])

    expect(groups.find(g => g.id === 'oefenen')?.tabs).toEqual(['grammatica', 'quiz', 'cloze', 'oefensessie', 'taaleilanden', 'afbeeldingen'])
    expect(groups.find(g => g.id === 'hulpmiddelen')?.tabs).toEqual(['links', 'herschrijver', 'vertaler'])
    expect(groups.map(g => g.id)).toEqual(TAB_GROUPS.map(g => g.id))
  })
})
