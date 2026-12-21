'use client'

import { SessionProvider } from 'next-auth/react'
import { PreferencesProvider } from './hooks/usePreferences'

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <SessionProvider>
      <PreferencesProvider>{children}</PreferencesProvider>
    </SessionProvider>
  )
}
