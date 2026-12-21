import { useState } from 'react'
import { usePasswordLogin } from '../hooks/usePasswordLogin'

interface LoginScreenProps {
  authError: string | null
  onDismissError: () => void
  onSignIn: () => void
}

const INPUT_CLASS = 'w-full text-sm border rounded px-3 py-2 bg-white text-gray-700'

export function LoginScreen({ authError, onDismissError, onSignIn }: LoginScreenProps) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const { sending, error, loginAsync } = usePasswordLogin()

  const submitAsync = (e: React.FormEvent) => {
    e.preventDefault()
    return loginAsync(email, password)
  }

  return (
    <main className="min-h-screen flex flex-col items-center justify-center gap-6 p-4 text-center">
      <div className="max-w-sm space-y-2">
        <h1 className="text-3xl font-bold tracking-tight">Zeg Het Maar</h1>
        <p className="text-gray-600">Een app om Nederlands te leren: oefen frases, schrijven, luisteren en meer.</p>
      </div>
      {authError && (
        <div className="flex items-start justify-between gap-3 max-w-sm w-full p-3 rounded border border-red-200 bg-red-50 text-sm text-red-700 text-left">
          <span>{authError}</span>
          <button
            onClick={onDismissError}
            className="text-red-400 hover:text-red-600 leading-none shrink-0"
            title="Sluiten"
          >
            ✕
          </button>
        </div>
      )}
      <form onSubmit={submitAsync} className="max-w-sm w-full space-y-2 text-left">
        <input
          type="email"
          autoComplete="username"
          value={email}
          onChange={e => setEmail(e.target.value)}
          aria-label="E-mailadres"
          placeholder="E-mailadres"
          className={INPUT_CLASS}
        />
        <input
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={e => setPassword(e.target.value)}
          aria-label="Wachtwoord"
          placeholder="Wachtwoord"
          className={INPUT_CLASS}
        />
        {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
        <button
          type="submit"
          disabled={sending || !email || !password}
          className="w-full px-5 py-2.5 rounded bg-blue-600 text-white font-medium hover:bg-blue-700 disabled:opacity-50"
        >
          Inloggen
        </button>
      </form>
      <div className="flex items-center gap-3 max-w-sm w-full text-sm text-gray-500">
        <span className="flex-1 border-t" />
        of
        <span className="flex-1 border-t" />
      </div>
      <button
        onClick={onSignIn}
        className="px-5 py-2.5 rounded bg-blue-600 text-white font-medium hover:bg-blue-700"
      >
        Inloggen met Google
      </button>
    </main>
  )
}
