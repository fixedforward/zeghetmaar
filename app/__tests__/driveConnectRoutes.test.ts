// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { NextRequest } from 'next/server'
import { useMemoryMongoStore } from './helpers/memoryMongo'
import { USER_A, addTestUserAsync, loginAs } from './helpers/testUsers'
import type { AppStore, UserStore } from '../lib/store/types'

const { authMock, store, storeForUser, exchangeMock } = vi.hoisted(() => ({
  authMock: vi.fn(),
  store: {} as AppStore,
  storeForUser: vi.fn<(userId: string) => UserStore>(),
  exchangeMock: vi.fn(),
}))

vi.mock('@/auth', () => ({ auth: authMock }))
vi.mock('@/app/lib/store', () => ({ store, storeForUser }))
vi.mock('@/app/lib/config', () => ({
  config: { auth: { oauth2Providers: { google: { clientId: 'client-1', clientSecret: 'secret-1' } } } },
}))
vi.mock('@/app/lib/driveBucket', async importOriginal => ({
  ...(await importOriginal<typeof import('../lib/driveBucket')>()),
  exchangeDriveCodeAsync: exchangeMock,
}))

import { GET as connect } from '../api/drive/connect/route'
import { GET as callback } from '../api/drive/callback/route'
import { GET as status } from '../api/drive/status/route'

const ADMIN = 'admin@example.com'
const BUCKET = { email: 'bucket@example.com', refreshToken: 'refresh-1' }
const STATE_COOKIE = 'drive_oauth_state'

const connectRequest = () => new NextRequest('http://localhost/api/drive/connect')

const callbackRequest = (query: string, cookie?: string) =>
  new NextRequest(`http://localhost/api/drive/callback?${query}`, cookie ? { headers: { cookie: `${STATE_COOKIE}=${cookie}` } } : {})

const redirectTarget = (res: Response) => {
  const url = new URL(res.headers.get('location') ?? '')
  return url.pathname + url.search
}

describe('/api/drive', () => {
  useMemoryMongoStore(store, storeForUser)

  beforeEach(async () => {
    exchangeMock.mockReset()
    exchangeMock.mockResolvedValue(BUCKET)
    await addTestUserAsync(store, ADMIN, { isAdmin: true })
    await addTestUserAsync(store, USER_A)
    loginAs(authMock, ADMIN)
  })

  describe('GET /api/drive/connect', () => {
    it('answers 401 when logged out and 403 for a user who is not an admin', async () => {
      loginAs(authMock, null)
      expect((await connect(connectRequest())).status).toBe(401)

      loginAs(authMock, USER_A)
      expect((await connect(connectRequest())).status).toBe(403)
    })

    it('redirects the admin to Google and sets a state cookie that equals the url\'s state', async () => {
      const res = await connect(connectRequest())

      expect(res.status).toBe(302)
      const location = new URL(res.headers.get('location') ?? '')
      expect(location.origin).toBe('https://accounts.google.com')
      const cookie = (res as import('next/server').NextResponse).cookies.get(STATE_COOKIE)
      expect(cookie?.value).toMatch(/^[0-9a-f]{16,}$/)
      expect(location.searchParams.get('state')).toBe(cookie?.value)
    })
  })

  describe('GET /api/drive/callback', () => {
    it('answers 403 for a user who is not an admin', async () => {
      loginAs(authMock, USER_A)

      expect((await callback(callbackRequest('code=c&state=abc', 'abc'))).status).toBe(403)
      expect(exchangeMock).not.toHaveBeenCalled()
      expect(await store.settings.getDriveBucketAsync()).toBeNull()
    })

    it.each([
      ['no cookie', callbackRequest('code=c&state=abc')],
      ['a cookie that differs from the state', callbackRequest('code=c&state=abc', 'other')],
    ])('answers 400 with %s and saves nothing', async (_, req) => {
      const res = await callback(req)

      expect(res.status).toBe(400)
      expect((await res.json()).error).toBe('Ongeldige aanvraag.')
      expect(exchangeMock).not.toHaveBeenCalled()
      expect(await store.settings.getDriveBucketAsync()).toBeNull()
    })

    it('saves the bucket, redirects to /?drive=gekoppeld and clears the state cookie', async () => {
      const res = await callback(callbackRequest('code=code-1&state=abc', 'abc'))

      expect(res.status).toBe(302)
      expect(redirectTarget(res)).toBe('/?drive=gekoppeld')
      expect(exchangeMock).toHaveBeenCalledWith('http://localhost', 'code-1')
      expect(await store.settings.getDriveBucketAsync()).toEqual(BUCKET)
      expect((res as import('next/server').NextResponse).cookies.get(STATE_COOKIE)?.value).toBe('')
    })

    it('redirects to /?drive=geweigerd when Google sends an error, and saves nothing', async () => {
      const res = await callback(callbackRequest('error=access_denied&state=abc', 'abc'))

      expect(res.status).toBe(302)
      expect(redirectTarget(res)).toBe('/?drive=geweigerd')
      expect(exchangeMock).not.toHaveBeenCalled()
      expect(await store.settings.getDriveBucketAsync()).toBeNull()
    })
  })

  describe('GET /api/drive/status', () => {
    it('answers 403 for a user who is not an admin', async () => {
      loginAs(authMock, USER_A)

      expect((await status()).status).toBe(403)
    })

    it('returns a null email when Drive is not connected', async () => {
      expect(await (await status()).json()).toEqual({ email: null })
    })

    it('returns the connected email and never the token', async () => {
      await store.settings.setDriveBucketAsync(BUCKET)

      const res = await status()

      expect(await res.json()).toEqual({ email: BUCKET.email })
    })
  })
})
