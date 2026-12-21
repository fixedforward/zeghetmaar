import { useEffect, useState } from 'react'
import { useUsers } from '../hooks/useUsers'

export function UsersSettings() {
  const { users, loading, error, addAsync, setDisabledAsync, setPasswordAsync, loadAsync } = useUsers()
  const [email, setEmail] = useState('')
  const [passwordUserId, setPasswordUserId] = useState<string | null>(null)
  const [password, setPassword] = useState('')

  useEffect(() => {
    loadAsync()
  }, [loadAsync])

  const submitAsync = async (e: React.FormEvent) => {
    e.preventDefault()
    if (await addAsync(email)) setEmail('')
  }

  const savePasswordAsync = async (e: React.FormEvent, id: string) => {
    e.preventDefault()
    if (await setPasswordAsync(id, password)) {
      setPasswordUserId(null)
      setPassword('')
    }
  }

  const cancelPassword = () => {
    setPasswordUserId(null)
    setPassword('')
  }

  return (
    <div className="space-y-2">
      <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">Gebruikers</p>
      {loading && users.length === 0 && <p className="text-sm text-gray-500">Laden…</p>}
      <ul className="space-y-1">
        {users.map(user => (
          <li key={user.id} className="border rounded px-2 py-1.5 space-y-1.5">
            <div className="flex items-center gap-2">
              <span className={`text-sm flex-1 break-all ${user.disabled ? 'text-gray-400' : 'text-gray-800'}`}>{user.email}</span>
              {user.isAdmin && <span className="text-xs text-gray-500">(admin)</span>}
              {user.disabled && <span className="text-xs text-gray-500">uitgeschakeld</span>}
              {user.hasPassword && <span className="text-xs text-gray-500">wachtwoord ingesteld</span>}
            </div>
            {!user.isAdmin && (
              <div className="flex gap-2">
                <button
                  onClick={() => setDisabledAsync(user.id, !user.disabled)}
                  className="text-xs border rounded px-2 py-1 bg-white text-gray-700 hover:bg-gray-100"
                >
                  {user.disabled ? 'Inschakelen' : 'Uitschakelen'}
                </button>
                {passwordUserId !== user.id && (
                  <button
                    onClick={() => {
                      setPasswordUserId(user.id)
                      setPassword('')
                    }}
                    className="text-xs border rounded px-2 py-1 bg-white text-gray-700 hover:bg-gray-100"
                  >
                    Wachtwoord instellen
                  </button>
                )}
              </div>
            )}
            {passwordUserId === user.id && (
              <form onSubmit={e => savePasswordAsync(e, user.id)} className="flex gap-2">
                <input
                  type="password"
                  autoComplete="new-password"
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  aria-label={`Nieuw wachtwoord voor ${user.email}`}
                  placeholder="Nieuw wachtwoord"
                  className="flex-1 min-w-0 text-sm border rounded px-2 py-1 bg-white text-gray-700"
                />
                <button type="submit" className="text-xs border rounded px-2 py-1 bg-white text-gray-700 hover:bg-gray-100">
                  Opslaan
                </button>
                <button type="button" onClick={cancelPassword} className="text-xs border rounded px-2 py-1 bg-white text-gray-700 hover:bg-gray-100">
                  Annuleren
                </button>
              </form>
            )}
          </li>
        ))}
      </ul>
      <form onSubmit={submitAsync} className="flex gap-2">
        <input
          type="text"
          value={email}
          onChange={e => setEmail(e.target.value)}
          aria-label="E-mailadres"
          placeholder="E-mailadres"
          className="flex-1 min-w-0 text-sm border rounded px-2 py-1 bg-white text-gray-700"
        />
        <button type="submit" className="text-sm border rounded px-2 py-1 bg-white text-gray-700 hover:bg-gray-100">
          Toevoegen
        </button>
      </form>
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
    </div>
  )
}
