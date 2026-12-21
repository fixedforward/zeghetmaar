import { NextResponse } from 'next/server'
import { FORBIDDEN_MESSAGE, UNAUTHORIZED_MESSAGE, type CurrentUser } from '../../lib/currentUser'
import type { AppUser, UserStore } from '../../lib/store/types'

type PartialUserStore = { [K in keyof UserStore]?: Partial<UserStore[K]> }

export const TEST_USER: AppUser = {
  id: 'test-user',
  email: 'me@example.com',
  isAdmin: false,
  createdAt: '2024-01-01T00:00:00.000Z',
}

export const loggedInAs = (user: AppUser = TEST_USER, store: PartialUserStore = {}): CurrentUser => ({
  user,
  store: store as UserStore,
})

export const loggedOut = (): CurrentUser => ({
  response: NextResponse.json({ error: UNAUTHORIZED_MESSAGE }, { status: 401 }),
})

export const noAccess = (): CurrentUser => ({
  response: NextResponse.json({ error: FORBIDDEN_MESSAGE }, { status: 403 }),
})
