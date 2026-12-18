import { useState } from 'react'

export type MongoCheckResult =
  | { ok: true; ms: number; provider: string }
  | { ok: false; error: string }

export function useMongoCheck() {
  const [checking, setChecking] = useState(false)
  const [result, setResult] = useState<MongoCheckResult | null>(null)

  const checkAsync = async () => {
    setChecking(true)
    setResult(null)
    try {
      const res = await fetch('/api/health/mongo')
      const data = await res.json().catch(() => ({}))
      setResult(res.ok && data.ok
        ? { ok: true, ms: data.ms, provider: data.provider }
        : { ok: false, error: data.error || `Test mislukt (HTTP ${res.status}).` })
    } catch (err) {
      console.error('[useMongoCheck] Request failed:', err)
      setResult({ ok: false, error: 'Test mislukt: geen antwoord van de server.' })
    } finally {
      setChecking(false)
    }
  }

  return { checking, result, checkAsync }
}
