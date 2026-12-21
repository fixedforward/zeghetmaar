export function useDriveSettings(): {
  email: string | null
  loading: boolean
  error: string | null
  loadAsync: () => Promise<void>
} {
  throw new Error('Not implemented')
}
