import { NextResponse } from 'next/server'
import { auth } from '@/auth'
import { store, storeForUser } from '@/app/lib/store'
import type { AppUser, UserStore } from './store/types'

export const UNAUTHORIZED_MESSAGE = 'Login om feature te gebruiken.'
export const FORBIDDEN_MESSAGE = 'Je hebt geen toegang.'

export type CurrentUser =
  | { user: AppUser; store: UserStore; response?: undefined }
  | { response: NextResponse; user?: undefined; store?: undefined }

const unauthorized = (): CurrentUser => ({ response: NextResponse.json({ error: UNAUTHORIZED_MESSAGE }, { status: 401 }) })
const forbidden = (): CurrentUser => ({ response: NextResponse.json({ error: FORBIDDEN_MESSAGE }, { status: 403 }) })

async function activeUserAsync(email: string | null | undefined): Promise<AppUser | null> {
  if (!email) return null
  const user = await store.users.getByEmailAsync(email)
  return user && !user.disabled ? user : null
}

export async function requireUserAsync(): Promise<CurrentUser> {
  const email = (await auth())?.user?.email
  if (!email) return unauthorized()
  const user = await activeUserAsync(email)
  if (!user) return forbidden()
  return { user, store: storeForUser(user.id) }
}

export async function requireAdminAsync(): Promise<CurrentUser> {
  const current = await requireUserAsync()
  if (current.response || current.user.isAdmin) return current
  return forbidden()
}

export async function isAllowedSignInAsync(email: string | null | undefined): Promise<boolean> {
  return (await activeUserAsync(email)) !== null
}
