export function usePasswordLogin(): {
  sending: boolean
  error: string | null
  loginAsync: (email: string, password: string) => Promise<void>
} {
  throw new Error('Not implemented')
}
