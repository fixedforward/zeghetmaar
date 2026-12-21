import { NextResponse } from 'next/server'
import { requireAdminAsync } from '@/app/lib/currentUser'
import { getMongoDbAsync } from '@/app/lib/mongoClient'

export async function GET() {
  const current = await requireAdminAsync()
  if (current.response) return current.response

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
