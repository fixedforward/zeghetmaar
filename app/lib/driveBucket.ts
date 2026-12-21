import { google } from 'googleapis'
import type { NextRequest } from 'next/server'
import { config } from './config'
import { GOOGLE_DRIVE_SCOPE } from './googleDriveAuth'

export const DRIVE_NOT_CONNECTED = 'Drive is niet gekoppeld. Vraag de beheerder om Drive te koppelen.'

export const DRIVE_STATE_COOKIE = 'drive_oauth_state'

const CALLBACK_PATH = '/api/drive/callback'

function oauthClient(origin: string) {
  const { clientId, clientSecret } = config.auth.oauth2Providers.google
  return new google.auth.OAuth2(clientId, clientSecret, `${origin}${CALLBACK_PATH}`)
}

export function buildDriveConnectUrl(origin: string, state: string): string {
  return oauthClient(origin).generateAuthUrl({
    access_type: 'offline',
    prompt: 'consent',
    scope: ['openid', 'email', GOOGLE_DRIVE_SCOPE],
    state,
  })
}

export function requestOrigin(req: NextRequest): string {
  const host = req.headers.get('x-forwarded-host') ?? req.headers.get('host')
  const proto = req.headers.get('x-forwarded-proto')
  if (proto && host) return `${proto}://${host}`
  return req.nextUrl.origin
}

export async function exchangeDriveCodeAsync(origin: string, code: string): Promise<{ email: string; refreshToken: string }> {
  const client = oauthClient(origin)
  const { tokens } = await client.getToken(code)
  if (!tokens.refresh_token) throw new Error('Google sent no refresh token.')
  if (!tokens.id_token) throw new Error('Google sent no id token.')
  const ticket = await client.verifyIdToken({ idToken: tokens.id_token, audience: config.auth.oauth2Providers.google.clientId })
  const email = ticket.getPayload()?.email
  if (!email) throw new Error('Google sent no email address.')
  return { email, refreshToken: tokens.refresh_token }
}
