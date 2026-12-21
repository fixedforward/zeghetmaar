import { NextRequest, NextResponse } from 'next/server'
import { store } from '@/app/lib/store'
import { requireUserAsync } from '@/app/lib/currentUser'
import { readJsonBody } from '@/app/lib/requestBody'
import { PASSWORD_TOO_SHORT, hashPasswordAsync, isValidPassword, verifyPasswordAsync } from '@/app/lib/password'

export async function PUT(req: NextRequest): Promise<NextResponse> {
  const current = await requireUserAsync()
  if (current.response) return current.response

  const { currentPassword, newPassword } = await readJsonBody(req)
  if (!isValidPassword(newPassword)) return NextResponse.json({ error: PASSWORD_TOO_SHORT }, { status: 400 })

  const storedHash = await store.users.getPasswordHashAsync(current.user.id)
  if (storedHash) {
    const matches = typeof currentPassword === 'string' && (await verifyPasswordAsync(currentPassword, storedHash))
    if (!matches) return NextResponse.json({ error: 'Je huidige wachtwoord klopt niet.' }, { status: 400 })
  }

  await store.users.setPasswordHashAsync(current.user.id, await hashPasswordAsync(newPassword))
  return NextResponse.json({ ok: true })
}
