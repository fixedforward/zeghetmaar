import { useCallback, useState } from 'react'
import type { AppUser } from '../lib/store/types'

export function useUsers() {
  const [users, setUsers] = useState<AppUser[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const requestAsync = useCallback(async (init: RequestInit | undefined, fallbackError: string): Promise<boolean> => {
    try {
      const res = await fetch('/api/users', init)
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setError(data.error || fallbackError)
        return false
      }
      setUsers(data.users)
      setError(null)
      return true
    } catch (err) {
      console.error('[useUsers] request failed:', err)
      setError(fallbackError)
      return false
    }
  }, [])

  const loadAsync = useCallback(async () => {
    setLoading(true)
    await requestAsync(undefined, 'Gebruikers laden mislukt.')
    setLoading(false)
  }, [requestAsync])

  const sendAsync = (method: string, body: unknown, fallbackError: string) =>
    requestAsync({
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }, fallbackError)

  const addAsync = (email: string) => sendAsync('POST', { email }, 'Toevoegen mislukt.')
  const setDisabledAsync = (id: string, disabled: boolean) => sendAsync('PUT', { id, disabled }, 'Opslaan mislukt.')

  const setPasswordAsync = (id: string, password: string): Promise<boolean> => {
    void id
    void password
    throw new Error('Not implemented')
  }

  return { users, loading, error, addAsync, setDisabledAsync, setPasswordAsync, loadAsync }
}
