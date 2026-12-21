import { useEffect, useState } from 'react'

export function useMe(loggedIn: boolean): { isAdmin: boolean } {
  const [isAdmin, setIsAdmin] = useState(false)

  useEffect(() => {
    if (!loggedIn) {
      setIsAdmin(false)
      return
    }
    let cancelled = false
    const loadAsync = async () => {
      try {
        const res = await fetch('/api/me')
        const data = await res.json().catch(() => ({}))
        if (!cancelled) setIsAdmin(res.ok && data.isAdmin === true)
      } catch (err) {
        console.error('[useMe] load failed:', err)
        if (!cancelled) setIsAdmin(false)
      }
    }
    loadAsync()
    return () => {
      cancelled = true
    }
  }, [loggedIn])

  return { isAdmin }
}
