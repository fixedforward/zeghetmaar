import { useCallback, useEffect, useState } from 'react'
import type { Tab } from '../types'
import { ALL_TABS, TAB_GROUPS, orderTabGroups } from '../config/tabs'

export const TAB_ORDER_STORAGE_KEY = 'tab-order'

const DEFAULT_TAB_ORDER: Tab[] = TAB_GROUPS.flatMap(g => g.tabs)

// Keeps the saved order of known tabs; a tab added later goes in at its default place, after the saved ones.
export function normalizeTabOrder(stored: unknown): Tab[] {
  const saved = Array.isArray(stored) ? stored.filter((t): t is Tab => ALL_TABS.includes(t as Tab)) : []
  const unique = [...new Set(saved)]
  return [...unique, ...DEFAULT_TAB_ORDER.filter(t => !unique.includes(t))]
}

// My order of the tabs inside each menu group, changed in Instellingen and saved per device.
export function useTabOrder() {
  const [order, setOrder] = useState<Tab[]>(DEFAULT_TAB_ORDER)

  useEffect(() => {
    try {
      const stored = localStorage.getItem(TAB_ORDER_STORAGE_KEY)
      if (stored) setOrder(normalizeTabOrder(JSON.parse(stored)))
    } catch {
      // localStorage unavailable or corrupt — keep the default order.
    }
  }, [])

  const move = useCallback((tab: Tab, step: -1 | 1) => {
    const group = orderTabGroups(order).find(g => g.tabs.includes(tab))
    const other = group?.tabs[group.tabs.indexOf(tab) + step]
    if (!other) return
    const next = order.map(t => (t === tab ? other : t === other ? tab : t))
    setOrder(next)
    try {
      localStorage.setItem(TAB_ORDER_STORAGE_KEY, JSON.stringify(next))
    } catch {
      // The order just won't persist across reloads.
    }
  }, [order])

  return {
    groups: orderTabGroups(order),
    moveUp: (tab: Tab) => move(tab, -1),
    moveDown: (tab: Tab) => move(tab, 1),
  }
}
