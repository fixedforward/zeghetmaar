import { randomBytes } from 'crypto'
import { NextRequest, NextResponse } from 'next/server'
import { requireAdminAsync } from '@/app/lib/currentUser'
import { buildDriveConnectUrl, DRIVE_STATE_COOKIE, requestOrigin } from '@/app/lib/driveBucket'

export async function GET(req: NextRequest) {
  const current = await requireAdminAsync()
  if (current.response) return current.response

  const origin = requestOrigin(req)
  const state = randomBytes(16).toString('hex')
  const res = NextResponse.redirect(buildDriveConnectUrl(origin, state), 302)
  res.cookies.set(DRIVE_STATE_COOKIE, state, {
    httpOnly: true,
    sameSite: 'lax',
    secure: origin.startsWith('https:'),
    path: '/api/drive',
    maxAge: 600,
  })
  return res
}
