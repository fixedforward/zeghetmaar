import { useCallback, useState } from 'react'

export function useDriveSettings() {
  const [email, setEmail] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const loadAsync = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch('/api/drive/status')
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setError(data.error || 'Drive-status laden mislukt.')
      } else {
        setEmail(data.email ?? null)
        setError(null)
      }
    } catch (err) {
      console.error('[useDriveSettings] load failed:', err)
      setError('Drive-status laden mislukt.')
    } finally {
      setLoading(false)
    }
  }, [])

  return { email, loading, error, loadAsync }
}
