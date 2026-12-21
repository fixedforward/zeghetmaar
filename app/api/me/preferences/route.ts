import { NextRequest, NextResponse } from 'next/server'
import { requireUserAsync } from '@/app/lib/currentUser'
import { parsePreferences } from '@/app/lib/preferences'
import { readJsonBody } from '@/app/lib/requestBody'
import { store } from '@/app/lib/store'

export async function GET(): Promise<NextResponse> {
  const current = await requireUserAsync()
  if (current.response) return current.response
  return NextResponse.json({ preferences: current.user.preferences ?? {} })
}

export async function PUT(req: NextRequest): Promise<NextResponse> {
  const current = await requireUserAsync()
  if (current.response) return current.response
  const parsed = parsePreferences(await readJsonBody(req))
  if (Object.keys(parsed).length === 0) return NextResponse.json({ error: 'Ongeldige voorkeuren.' }, { status: 400 })
  const preferences = await store.users.setPreferencesAsync(current.user.id, parsed)
  return NextResponse.json({ preferences: preferences ?? {} })
}
