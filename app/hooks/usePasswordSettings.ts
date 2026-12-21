import { useState } from 'react'

export function usePasswordSettings(hasPassword: boolean, onSaved?: () => void) {
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const saveAsync = async () => {
    setSaving(true)
    setSaved(false)
    setError(null)
    try {
      const res = await fetch('/api/me/password', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(hasPassword ? { currentPassword, newPassword } : { newPassword }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setError(data.error || 'Opslaan mislukt.')
        return
      }
      setCurrentPassword('')
      setNewPassword('')
      setSaved(true)
      onSaved?.()
    } catch (err) {
      console.error('[usePasswordSettings] save failed:', err)
      setError('Opslaan mislukt.')
    } finally {
      setSaving(false)
    }
  }

  return { currentPassword, setCurrentPassword, newPassword, setNewPassword, saving, saved, error, saveAsync }
}
