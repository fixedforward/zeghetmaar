import { useEffect, useState } from 'react'
import { useBedrockSettings, type BedrockStatus } from '../hooks/useBedrockSettings'
import { useHealthCheck } from '../hooks/useHealthCheck'

const SOURCE_LABELS = { settings: 'uit de database (hier opgeslagen)', config: 'uit config.json' } as const

function statusText(status: BedrockStatus): string {
  if (!status.source) return 'Nog geen API-key ingesteld.'
  const expiry = status.expiresAt
    ? ` · verloopt ${new Date(status.expiresAt).toLocaleString('nl-NL', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}`
    : ''
  return `Gebruikte key: ${SOURCE_LABELS[status.source]} · regio ${status.region}${expiry}`
}

function fallbackText(status: BedrockStatus): string {
  if (status.source === 'settings') {
    return status.hasConfigKey
      ? 'config.json heeft ook een key. Die wordt gebruikt als je deze verwijdert.'
      : 'config.json heeft geen key. Na Verwijderen werkt de AI niet meer.'
  }
  return 'Een key die je hier opslaat, gaat vóór config.json.'
}

export function BedrockSettings() {
  const { status, saving, error, loadAsync, saveAsync, clearAsync } = useBedrockSettings()
  const check = useHealthCheck('/api/health/bedrock')
  const [apiKey, setApiKey] = useState('')
  const [region, setRegion] = useState('')

  useEffect(() => { loadAsync() }, [loadAsync])

  const save = async () => {
    if (await saveAsync(apiKey, region)) {
      setApiKey('')
      setRegion('')
    }
  }

  return (
    <div className="space-y-2">
      <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">Amazon Bedrock</p>
      {status && (
        <>
          <p className="text-sm text-gray-700">{statusText(status)}</p>
          <p className="text-xs text-gray-500">{fallbackText(status)}</p>
        </>
      )}
      <input
        type="password"
        aria-label="Bedrock API-key"
        placeholder="Nieuwe API-key"
        autoComplete="off"
        value={apiKey}
        onChange={e => setApiKey(e.target.value)}
        className="w-full text-sm border rounded px-2 py-1"
      />
      <input
        aria-label="Regio"
        placeholder="Regio (leeg = uit de key), bijv. eu-west-1"
        value={region}
        onChange={e => setRegion(e.target.value)}
        className="w-full text-sm border rounded px-2 py-1"
      />
      <div className="flex flex-wrap gap-2">
        <button
          onClick={save}
          disabled={saving || !apiKey.trim()}
          className="text-sm border rounded px-2 py-1 bg-blue-500 text-white border-blue-500 hover:bg-blue-600 disabled:opacity-50"
        >
          Opslaan
        </button>
        {status?.source === 'settings' && (
          <button onClick={clearAsync} disabled={saving} className="text-sm border rounded px-2 py-1 bg-white text-gray-700 hover:bg-gray-100 disabled:opacity-50">
            Verwijderen uit database
          </button>
        )}
        <button
          onClick={check.checkAsync}
          disabled={check.checking || !status?.source}
          className="text-sm border rounded px-2 py-1 bg-white text-gray-700 hover:bg-gray-100 disabled:opacity-50"
        >
          {check.checking ? 'Bezig met testen…' : 'Test Bedrock-verbinding'}
        </button>
      </div>
      {error && <p role="alert" className="text-sm text-red-600">✗ {error}</p>}
      {check.result && (
        <p role="status" className={`text-sm ${check.result.ok ? 'text-green-700' : 'text-red-600'}`}>
          {check.result.ok ? `✓ Verbonden in ${check.result.ms} ms` : `✗ ${check.result.error}`}
        </p>
      )}
    </div>
  )
}
