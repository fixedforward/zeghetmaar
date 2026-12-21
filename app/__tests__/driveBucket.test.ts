// @vitest-environment node
import { describe, it, expect, vi } from 'vitest'
import { NextRequest } from 'next/server'

vi.mock('@/app/lib/config', () => ({
  config: { auth: { oauth2Providers: { google: { clientId: 'client-1', clientSecret: 'secret-1' } } } },
}))

import { buildDriveConnectUrl, requestOrigin } from '../lib/driveBucket'

describe('buildDriveConnectUrl', () => {
  const connectUrl = () => new URL(buildDriveConnectUrl('https://app.example', 'abc'))

  it('points to Google\'s consent screen with the app\'s client id and the callback', () => {
    const url = connectUrl()

    expect(url.origin).toBe('https://accounts.google.com')
    expect(url.searchParams.get('client_id')).toBe('client-1')
    expect(url.searchParams.get('redirect_uri')).toBe('https://app.example/api/drive/callback')
    expect(url.searchParams.get('response_type')).toBe('code')
    expect(url.searchParams.get('state')).toBe('abc')
  })

  it('asks for the drive scope plus openid and email', () => {
    const url = connectUrl()

    expect((url.searchParams.get('scope') ?? '').split(' ').sort()).toEqual([
      'email', 'https://www.googleapis.com/auth/drive', 'openid',
    ])
  })

  it('asks for a refresh token every time', () => {
    const url = connectUrl()

    expect(url.searchParams.get('access_type')).toBe('offline')
    expect(url.searchParams.get('prompt')).toBe('consent')
  })
})

describe('requestOrigin', () => {
  const requestWith = (headers: Record<string, string>) =>
    new NextRequest('http://localhost:3000/api/drive/connect', { headers })

  it('uses the forwarded protocol and host behind a proxy', () => {
    const req = requestWith({ 'x-forwarded-proto': 'https', 'x-forwarded-host': 'app.example', host: 'internal:10000' })

    expect(requestOrigin(req)).toBe('https://app.example')
  })

  it('falls back to the request url without forwarded headers', () => {
    expect(requestOrigin(requestWith({}))).toBe('http://localhost:3000')
  })
})
