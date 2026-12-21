import { useState, useEffect } from 'react'
import { isDarkTheme, isThemeChoice, type ThemeChoice } from '../lib/theme'
import { usePreferences } from './usePreferences'

function applyTheme(choice: ThemeChoice) {
  const systemPrefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches
  document.documentElement.classList.toggle('dark', isDarkTheme(choice, systemPrefersDark))
}

export function useTheme() {
  const { preferences, loaded, setPreference } = usePreferences()
  const [theme, setThemeState] = useState<ThemeChoice>('systeem')

  useEffect(() => {
    if (!loaded || !isThemeChoice(preferences.theme)) return
    setThemeState(preferences.theme)
    applyTheme(preferences.theme)
  }, [loaded, preferences.theme])

  const setTheme = (choice: ThemeChoice) => {
    setThemeState(choice)
    setPreference('theme', choice)
    applyTheme(choice)
  }

  return { theme, setTheme }
}
