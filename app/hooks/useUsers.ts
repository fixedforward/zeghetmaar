import type { AppUser } from '../lib/store/types'

export function useUsers(): {
  users: AppUser[]
  loading: boolean
  error: string | null
  addAsync: (email: string) => Promise<boolean>
  setDisabledAsync: (id: string, disabled: boolean) => Promise<boolean>
  load: () => Promise<void>
} {
  throw new Error('Not implemented')
}
