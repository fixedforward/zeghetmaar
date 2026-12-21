export function usePasswordSettings(hasPassword: boolean): {
  currentPassword: string
  setCurrentPassword: (value: string) => void
  newPassword: string
  setNewPassword: (value: string) => void
  saving: boolean
  saved: boolean
  error: string | null
  saveAsync: () => Promise<void>
} {
  void hasPassword
  throw new Error('Not implemented')
}
