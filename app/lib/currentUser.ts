import type { NextResponse } from 'next/server'
import type { AppUser, UserStore } from './store/types'

export const UNAUTHORIZED_MESSAGE = 'Login om feature te gebruiken.'
export const FORBIDDEN_MESSAGE = 'Je hebt geen toegang.'

export type CurrentUser =
  | { user: AppUser; store: UserStore; response?: undefined }
  | { response: NextResponse; user?: undefined; store?: undefined }

export async function requireUserAsync(): Promise<CurrentUser> {
  throw new Error('Not implemented')
}

export async function requireAdminAsync(): Promise<CurrentUser> {
  throw new Error('Not implemented')
}

export async function isAllowedSignInAsync(email: string | null | undefined): Promise<boolean> {
  throw new Error('Not implemented')
}
