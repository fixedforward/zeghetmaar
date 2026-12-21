import { useCallback, useEffect, useState } from 'react'
import type { Tab } from '../types'
import { ALL_TABS, TAB_GROUPS, orderTabGroups, type TabGroup } from '../config/tabs'

export const TAB_ORDER_STORAGE_KEY = 'tab-order'
export const HIDDEN_TABS_STORAGE_KEY = 'tab-hidden'

const DEFAULT_TAB_ORDER: Tab[] = TAB_GROUPS.flatMap(g => g.tabs)

function knownTabs(stored: unknown): Tab[] {
  return Array.isArray(stored) ? [...new Set(stored.filter((t): t is Tab => ALL_TABS.includes(t as Tab)))] : []
}

// Keeps the saved order of known tabs; a tab added later goes in at its default place, after the saved ones.
export function normalizeTabOrder(stored: unknown): Tab[] {
  const saved = knownTabs(stored)
  return [...saved, ...DEFAULT_TAB_ORDER.filter(t => !saved.includes(t))]
}

// The groups without the hidden tabs; a group with every tab hidden is left out.
export function visibleTabGroups(groups: TabGroup[], hidden: Set<Tab>): TabGroup[] {
  return groups
    .map(group => ({ ...group, tabs: group.tabs.filter(tab => !hidden.has(tab)) }))
    .filter(group => group.tabs.length > 0)
}

function readStored(key: string): unknown {
  const stored = localStorage.getItem(key)
  return stored ? JSON.parse(stored) : null
}

function save(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // The setting just won't persist across reloads.
  }
}

// My menu, changed in Instellingen and saved per device: the order of the tabs inside each group, and which tabs are hidden.
export function useTabSettings() {
  const [order, setOrder] = useState<Tab[]>(DEFAULT_TAB_ORDER)
  const [hidden, setHidden] = useState<Set<Tab>>(new Set())

  useEffect(() => {
    try {
      setOrder(normalizeTabOrder(readStored(TAB_ORDER_STORAGE_KEY)))
    } catch {
      // localStorage unavailable or corrupt — keep the default order.
    }
    try {
      setHidden(new Set(knownTabs(readStored(HIDDEN_TABS_STORAGE_KEY))))
    } catch {
      // localStorage unavailable or corrupt — show every tab.
    }
  }, [])

  const move = useCallback((tab: Tab, step: -1 | 1) => {
    const group = orderTabGroups(order).find(g => g.tabs.includes(tab))
    const other = group?.tabs[group.tabs.indexOf(tab) + step]
    if (!other) return
    const next = order.map(t => (t === tab ? other : t === other ? tab : t))
    setOrder(next)
    save(TAB_ORDER_STORAGE_KEY, next)
  }, [order])

  // At least one tab stays in the menu.
  const toggleHidden = useCallback((tab: Tab) => {
    const next = new Set(hidden)
    if (next.has(tab)) next.delete(tab)
    else if (ALL_TABS.some(t => t !== tab && !next.has(t))) next.add(tab)
    else return
    setHidden(next)
    save(HIDDEN_TABS_STORAGE_KEY, [...next])
  }, [hidden])

  const groups = orderTabGroups(order)
  return {
    groups,
    visibleGroups: visibleTabGroups(groups, hidden),
    hidden,
    moveUp: (tab: Tab) => move(tab, -1),
    moveDown: (tab: Tab) => move(tab, 1),
    toggleHidden,
  }
}
