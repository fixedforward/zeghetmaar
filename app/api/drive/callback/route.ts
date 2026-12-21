import { NextRequest, NextResponse } from 'next/server'
import { requireAdminAsync } from '@/app/lib/currentUser'
import { DRIVE_STATE_COOKIE, exchangeDriveCodeAsync, requestOrigin } from '@/app/lib/driveBucket'
import { store } from '@/app/lib/store'

export async function GET(req: NextRequest) {
  const current = await requireAdminAsync()
  if (current.response) return current.response

  const origin = requestOrigin(req)
  const params = req.nextUrl.searchParams
  const state = params.get('state')
  const cookieState = req.cookies.get(DRIVE_STATE_COOKIE)?.value

  const finish = (res: NextResponse) => {
    res.cookies.delete({ name: DRIVE_STATE_COOKIE, path: '/api/drive' })
    return res
  }

  if (!state || !cookieState || state !== cookieState) {
    return finish(NextResponse.json({ error: 'Ongeldige aanvraag.' }, { status: 400 }))
  }
  if (params.get('error')) return finish(NextResponse.redirect(new URL('/?drive=geweigerd', origin), 302))

  const code = params.get('code')
  if (!code) return finish(NextResponse.json({ error: 'Ongeldige aanvraag.' }, { status: 400 }))

  try {
    await store.settings.setDriveBucketAsync(await exchangeDriveCodeAsync(origin, code))
  } catch (err) {
    console.error('[/api/drive/callback] Failed to connect Drive:', err)
    return finish(NextResponse.json({ error: 'Kon Drive niet koppelen.' }, { status: 500 }))
  }
  return finish(NextResponse.redirect(new URL('/?drive=gekoppeld', origin), 302))
}
