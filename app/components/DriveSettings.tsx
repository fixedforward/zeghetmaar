import { useEffect } from 'react'
import { useDriveSettings } from '../hooks/useDriveSettings'

export function DriveSettings() {
  const { email, loading, error, loadAsync } = useDriveSettings()

  useEffect(() => {
    loadAsync()
  }, [loadAsync])

  return (
    <div className="space-y-2">
      <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">Google Drive</p>
      {loading && !email ? (
        <p className="text-sm text-gray-500">Laden…</p>
      ) : (
        <p className="text-sm text-gray-700">{email ? `Gekoppeld: ${email}` : 'Niet gekoppeld'}</p>
      )}
      <button
        onClick={() => window.location.assign('/api/drive/connect')}
        className="text-sm border rounded px-2 py-1 bg-white text-gray-700 hover:bg-gray-100"
      >
        {email ? 'Opnieuw koppelen' : 'Drive koppelen'}
      </button>
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
    </div>
  )
}
