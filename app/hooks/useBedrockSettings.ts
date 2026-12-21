import { useCallback, useState } from 'react'

export interface BedrockStatus {
  source: 'settings' | 'config' | null
  region: string | null
  expiresAt: string | null
  hasConfigKey: boolean
}

export function useBedrockSettings() {
  const [status, setStatus] = useState<BedrockStatus | null>(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const requestAsync = useCallback(async (method: 'GET' | 'PUT' | 'DELETE', body?: unknown): Promise<boolean> => {
    setError(null)
    try {
      const res = await fetch('/api/settings/bedrock', {
        method,
        headers: body ? { 'Content-Type': 'application/json' } : undefined,
        body: body ? JSON.stringify(body) : undefined,
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setError(data.error || `Opslaan mislukt (HTTP ${res.status}).`)
        return false
      }
      setStatus(data)
      return true
    } catch (err) {
      console.error('[useBedrockSettings] Request failed:', err)
      setError('Geen antwoord van de server.')
      return false
    }
  }, [])

  const loadAsync = useCallback(() => requestAsync('GET'), [requestAsync])

  const saveAsync = async (apiKey: string, region: string) => {
    setSaving(true)
    try {
      return await requestAsync('PUT', { apiKey, region })
    } finally {
      setSaving(false)
    }
  }

  const clearAsync = async () => {
    setSaving(true)
    try {
      return await requestAsync('DELETE')
    } finally {
      setSaving(false)
    }
  }

  return { status, saving, error, loadAsync, saveAsync, clearAsync }
}
