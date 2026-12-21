import { useState } from 'react'
import { signIn } from 'next-auth/react'

const LOGIN_FAILED = 'E-mailadres of wachtwoord klopt niet.'

export function usePasswordLogin() {
  const [sending, setSending] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const loginAsync = async (email: string, password: string) => {
    setSending(true)
    setError(null)
    try {
      const res = await signIn('credentials', { email, password, redirect: false })
      if (!res || res.error || !res.ok) {
        setError(LOGIN_FAILED)
        return
      }
      window.location.reload()
    } catch (err) {
      console.error('[usePasswordLogin] login failed:', err)
      setError(LOGIN_FAILED)
    } finally {
      setSending(false)
    }
  }

  return { sending, error, loginAsync }
}
