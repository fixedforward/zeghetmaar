import { useState } from 'react'

export type HealthCheckResult =
  | { ok: true; ms: number }
  | { ok: false; error: string }

// Calls a /api/health/... route that answers { ok, ms } or { ok: false, error }.
export function useHealthCheck(path: string) {
  const [checking, setChecking] = useState(false)
  const [result, setResult] = useState<HealthCheckResult | null>(null)

  const checkAsync = async () => {
    setChecking(true)
    setResult(null)
    try {
      const res = await fetch(path)
      const data = await res.json().catch(() => ({}))
      setResult(res.ok && data.ok
        ? { ok: true, ms: data.ms }
        : { ok: false, error: data.error || `Test mislukt (HTTP ${res.status}).` })
    } catch (err) {
      console.error(`[useHealthCheck] ${path} failed:`, err)
      setResult({ ok: false, error: 'Test mislukt: geen antwoord van de server.' })
    } finally {
      setChecking(false)
    }
  }

  return { checking, result, checkAsync }
}
