import { NextResponse } from 'next/server'
import { auth } from '@/auth'
import { config } from '@/app/lib/config'
import { getMongoDbAsync } from '@/app/lib/mongoClient'

const UNAUTHORIZED = { error: 'Login om feature te gebruiken.' }

// Only pings: it works whatever database.provider is set to, so the uri can be checked before the switch.
export async function GET() {
  const session = await auth()
  if (!session) return NextResponse.json(UNAUTHORIZED, { status: 401 })

  if (!config.database.mongodb) {
    return NextResponse.json({ ok: false, error: 'database.mongodb.uri is niet ingesteld.' }, { status: 501 })
  }

  const startedAt = Date.now()
  try {
    const db = await getMongoDbAsync()
    await db.command({ ping: 1 })
    return NextResponse.json({ ok: true, ms: Date.now() - startedAt, provider: config.database.provider })
  } catch (err) {
    console.error('[/api/health/mongo] MongoDB ping failed:', err)
    const name = err instanceof Error ? err.name : 'Error'
    return NextResponse.json({ ok: false, error: `Geen verbinding met MongoDB (${name}).` }, { status: 503 })
  }
}
