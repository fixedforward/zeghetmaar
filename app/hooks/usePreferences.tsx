'use client'

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useSession } from 'next-auth/react'
import { LEGACY_STORAGE_KEYS, parsePreferences, toStoredPracticeSize } from '../lib/preferences'
import { THEME_STORAGE_KEY } from '../lib/theme'
import type { UserPreferences } from '../lib/store/types'

const ENDPOINT = '/api/me/preferences'

export interface PreferencesContextValue {
  preferences: UserPreferences
  loaded: boolean
  setPreference<K extends keyof UserPreferences>(key: K, value: UserPreferences[K]): void
}

const NO_PREFERENCES: PreferencesContextValue = { preferences: {}, loaded: false, setPreference: () => {} }

const PreferencesContext = createContext<PreferencesContextValue>(NO_PREFERENCES)

function readLegacy(key: string): unknown {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

function readLegacyJson(key: string): unknown {
  try {
    return JSON.parse(String(readLegacy(key)))
  } catch {
    return undefined
  }
}

function readLegacySize(key: string): unknown {
  const stored = readLegacy(key)
  return stored === null ? undefined : toStoredPracticeSize(Number(stored))
}

function readLegacyPreferences(): UserPreferences {
  return parsePreferences({
    theme: readLegacy(LEGACY_STORAGE_KEYS.theme),
    tabOrder: readLegacyJson(LEGACY_STORAGE_KEYS.tabOrder),
    hiddenTabs: readLegacyJson(LEGACY_STORAGE_KEYS.hiddenTabs),
    videoSize: readLegacy(LEGACY_STORAGE_KEYS.videoSize),
    lastVideo: readLegacyJson(LEGACY_STORAGE_KEYS.lastVideo),
    islandPracticeSize: readLegacySize(LEGACY_STORAGE_KEYS.islandPracticeSize),
    picturePracticeSize: readLegacySize(LEGACY_STORAGE_KEYS.picturePracticeSize),
  })
}

function writeThemeCopy(theme: string) {
  try {
    localStorage.setItem(THEME_STORAGE_KEY, theme)
  } catch {
    // The first paint just won't know the choice.
  }
}

async function sendAsync(method: 'GET' | 'PUT', body?: UserPreferences): Promise<UserPreferences> {
  const res = await fetch(ENDPOINT, body ? { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : { method })
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  return (await res.json()).preferences ?? {}
}

export function PreferencesProvider({ children }: { children: ReactNode }) {
  const { status } = useSession()
  const authenticated = status === 'authenticated'
  const [preferences, setPreferences] = useState<UserPreferences>({})
  const [loaded, setLoaded] = useState(false)
  const changedBeforeLoad = useRef<UserPreferences>({})

  useEffect(() => {
    if (!authenticated) {
      changedBeforeLoad.current = {}
      setPreferences(prev => (Object.keys(prev).length === 0 ? prev : {}))
      setLoaded(false)
      return
    }
    let cancelled = false
    const loadAsync = async () => {
      try {
        let server = await sendAsync('GET')
        if (Object.keys(server).length === 0) {
          const legacy = readLegacyPreferences()
          if (Object.keys(legacy).length > 0) server = await sendAsync('PUT', legacy)
        }
        if (cancelled) return
        const merged = { ...server, ...changedBeforeLoad.current }
        changedBeforeLoad.current = {}
        if (merged.theme) writeThemeCopy(merged.theme)
        setPreferences(merged)
        setLoaded(true)
      } catch (error) {
        console.error('[usePreferences] Kon voorkeuren niet laden.', error)
      }
    }
    void loadAsync()
    return () => { cancelled = true }
  }, [authenticated])

  const setPreference = useCallback(<K extends keyof UserPreferences>(key: K, value: UserPreferences[K]) => {
    setPreferences(prev => ({ ...prev, [key]: value }))
    changedBeforeLoad.current = { ...changedBeforeLoad.current, [key]: value }
    if (key === 'theme') writeThemeCopy(String(value))
    if (!authenticated) return
    sendAsync('PUT', { [key]: value }).catch(error => console.error('[usePreferences] Kon voorkeur niet opslaan.', error))
  }, [authenticated])

  const value = useMemo(() => ({ preferences, loaded, setPreference }), [preferences, loaded, setPreference])
  return <PreferencesContext.Provider value={value}>{children}</PreferencesContext.Provider>
}

export function usePreferences(): PreferencesContextValue {
  return useContext(PreferencesContext)
}
