import { NextResponse } from 'next/server'
import type { CurrentUser } from '../../lib/currentUser'
import type { AppUser, UserStore } from '../../lib/store/types'

// The route tests mock currentUser.ts, so its message constants can't be imported here.
const UNAUTHORIZED_MESSAGE = 'Login om feature te gebruiken.'
const FORBIDDEN_MESSAGE = 'Je hebt geen toegang.'

type PartialUserStore = { [K in keyof UserStore]?: Partial<UserStore[K]> }

export const TEST_USER: AppUser = {
  id: 'test-user',
  email: 'me@example.com',
  isAdmin: false,
  createdAt: '2024-01-01T00:00:00.000Z',
}

const UNLIMITED_AI_USAGE = { tryUseAsync: async () => true }

export const loggedInAs = (
  user: AppUser = TEST_USER,
  store: PartialUserStore = { aiUsage: UNLIMITED_AI_USAGE },
): CurrentUser => ({
  user,
  store: store as UserStore,
})

export const loggedOut = (): CurrentUser => ({
  response: NextResponse.json({ error: UNAUTHORIZED_MESSAGE }, { status: 401 }),
})

export const noAccess = (): CurrentUser => ({
  response: NextResponse.json({ error: FORBIDDEN_MESSAGE }, { status: 403 }),
})
