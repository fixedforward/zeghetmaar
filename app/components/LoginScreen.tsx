interface LoginScreenProps {
  authError: string | null
  onDismissError: () => void
  onSignIn: () => void
}

export function LoginScreen({ authError, onDismissError, onSignIn }: LoginScreenProps) {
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
      <button
        onClick={onSignIn}
        className="px-5 py-2.5 rounded bg-blue-600 text-white font-medium hover:bg-blue-700"
      >
        Inloggen met Google
      </button>
    </main>
  )
}
