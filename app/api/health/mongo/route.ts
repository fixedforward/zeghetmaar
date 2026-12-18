import { NextResponse } from 'next/server'
import { auth } from '@/auth'
import { getMongoDbAsync } from '@/app/lib/mongoClient'

const UNAUTHORIZED = { error: 'Login om feature te gebruiken.' }

export async function GET() {
  const session = await auth()
  if (!session) return NextResponse.json(UNAUTHORIZED, { status: 401 })

  const startedAt = Date.now()
  try {
    const db = await getMongoDbAsync()
    await db.command({ ping: 1 })
    return NextResponse.json({ ok: true, ms: Date.now() - startedAt })
  } catch (err) {
    console.error('[/api/health/mongo] MongoDB ping failed:', err)
    const name = err instanceof Error ? err.name : 'Error'
    return NextResponse.json({ ok: false, error: `Geen verbinding met MongoDB (${name}).` }, { status: 503 })
  }
}
