'use client'

import type { ReactNode } from 'react'
import type { UserPreferences } from '../lib/store/types'

export interface PreferencesContextValue {
  preferences: UserPreferences
  loaded: boolean
  setPreference<K extends keyof UserPreferences>(key: K, value: UserPreferences[K]): void
}

export function PreferencesProvider({ children }: { children: ReactNode }) {
  return <>{children}</>
}

export function usePreferences(): PreferencesContextValue {
  throw new Error('Not implemented')
}
