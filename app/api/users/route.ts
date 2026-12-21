import { NextRequest, NextResponse } from 'next/server'
import { store } from '@/app/lib/store'
import { UserEmailTakenError } from '@/app/lib/store/types'
import { requireAdminAsync } from '@/app/lib/currentUser'
import { readJsonBody } from '@/app/lib/requestBody'
import { DRIVE_NOT_CONNECTED } from '@/app/lib/driveBucket'
import { ensureUserFoldersAsync } from '@/app/lib/userFolders'
import { PASSWORD_TOO_SHORT, hashPasswordAsync, isValidPassword } from '@/app/lib/password'

async function usersResponseAsync(status = 200) {
  return NextResponse.json({ users: await store.users.listAsync() }, { status })
}

export async function GET() {
  const current = await requireAdminAsync()
  if (current.response) return current.response
  return usersResponseAsync()
}

export async function POST(req: NextRequest) {
  const current = await requireAdminAsync()
  if (current.response) return current.response

  const body = await readJsonBody(req)
  const email = typeof body.email === 'string' ? body.email.trim() : ''
  if (!email.includes('@')) return NextResponse.json({ error: 'Vul een geldig e-mailadres in.' }, { status: 400 })

  if (!(await store.settings.getDriveBucketAsync())) {
    return NextResponse.json({ error: DRIVE_NOT_CONNECTED }, { status: 503 })
  }

  let newUser
  try {
    newUser = await store.users.addAsync(email)
  } catch (err) {
    if (err instanceof UserEmailTakenError) {
      return NextResponse.json({ error: 'Dit e-mailadres heeft al toegang.' }, { status: 409 })
    }
    throw err
  }

  try {
    await ensureUserFoldersAsync(newUser)
  } catch (err) {
    console.error('[/api/users] Failed to make the Drive folders:', err)
    return NextResponse.json(
      { error: 'Gebruiker toegevoegd, maar de Drive-mappen zijn niet gemaakt. Ze worden gemaakt zodra die gebruiker de app opent.' },
      { status: 500 },
    )
  }
  return usersResponseAsync(201)
}

export async function PUT(req: NextRequest) {
  const current = await requireAdminAsync()
  if (current.response) return current.response

  const body = await readJsonBody(req)
  const { id, disabled, password } = body
  if (typeof id !== 'string' || !id || (typeof disabled !== 'boolean' && password === undefined)) {
    return NextResponse.json({ error: 'Ongeldige aanvraag.' }, { status: 400 })
  }

  if (password !== undefined) {
    if (!isValidPassword(password)) return NextResponse.json({ error: PASSWORD_TOO_SHORT }, { status: 400 })
    const withPassword = await store.users.setPasswordHashAsync(id, await hashPasswordAsync(password))
    if (!withPassword) return NextResponse.json({ error: 'Gebruiker niet gevonden.' }, { status: 404 })
  }

  if (typeof disabled !== 'boolean') return usersResponseAsync()
  if (id === current.user.id) {
    return NextResponse.json({ error: 'Je kunt jezelf niet uitschakelen.' }, { status: 400 })
  }

  const updated = await store.users.setDisabledAsync(id, disabled)
  if (!updated) return NextResponse.json({ error: 'Gebruiker niet gevonden.' }, { status: 404 })
  return usersResponseAsync()
}
