import { useCallback, useEffect, useState } from 'react'

export function useMe(loggedIn: boolean): { isAdmin: boolean; hasPassword: boolean; reloadAsync: () => Promise<void> } {
  const [isAdmin, setIsAdmin] = useState(false)
  const [hasPassword, setHasPassword] = useState(false)

  const reloadAsync = useCallback(async () => {
    try {
      const res = await fetch('/api/me')
      const data = await res.json().catch(() => ({}))
      setIsAdmin(res.ok && data.isAdmin === true)
      setHasPassword(res.ok && data.hasPassword === true)
    } catch (err) {
      console.error('[useMe] load failed:', err)
      setIsAdmin(false)
      setHasPassword(false)
    }
  }, [])

  useEffect(() => {
    if (!loggedIn) {
      setIsAdmin(false)
      setHasPassword(false)
      return
    }
    reloadAsync()
  }, [loggedIn, reloadAsync])

  return { isAdmin, hasPassword, reloadAsync }
}
