import { usePasswordSettings } from '../hooks/usePasswordSettings'

interface PasswordSettingsProps {
  hasPassword: boolean
  onSaved?: () => void
}

const INPUT_CLASS = 'w-full text-sm border rounded px-2 py-1 bg-white text-gray-700'

export function PasswordSettings({ hasPassword, onSaved }: PasswordSettingsProps) {
  const { currentPassword, setCurrentPassword, newPassword, setNewPassword, saving, saved, error, saveAsync } =
    usePasswordSettings(hasPassword, onSaved)

  const submitAsync = (e: React.FormEvent) => {
    e.preventDefault()
    return saveAsync()
  }

  return (
    <form onSubmit={submitAsync} className="space-y-2">
      <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">
        {hasPassword ? 'Wachtwoord wijzigen' : 'Wachtwoord instellen'}
      </p>
      {hasPassword && (
        <input
          type="password"
          autoComplete="current-password"
          value={currentPassword}
          onChange={e => setCurrentPassword(e.target.value)}
          aria-label="Huidig wachtwoord"
          placeholder="Huidig wachtwoord"
          className={INPUT_CLASS}
        />
      )}
      <input
        type="password"
        autoComplete="new-password"
        value={newPassword}
        onChange={e => setNewPassword(e.target.value)}
        aria-label="Nieuw wachtwoord"
        placeholder="Nieuw wachtwoord"
        className={INPUT_CLASS}
      />
      <button
        type="submit"
        disabled={saving || !newPassword || (hasPassword && !currentPassword)}
        className="text-sm border rounded px-2 py-1 bg-white text-gray-700 hover:bg-gray-100 disabled:opacity-50"
      >
        Wachtwoord opslaan
      </button>
      {saved && <p role="status" className="text-sm text-green-700">Wachtwoord opgeslagen.</p>}
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
    </form>
  )
}
