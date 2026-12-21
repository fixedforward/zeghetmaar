import { NextRequest, NextResponse } from 'next/server'
import { requireUserAsync } from '@/app/lib/currentUser'
import { isValidIsoDate, isPracticeLogType } from '@/app/lib/practiceLog'

export async function GET(_req: NextRequest, { params }: { params: Promise<{ type: string }> }) {
  const current = await requireUserAsync()
  if (current.response) return current.response
  const { store } = current

  const { type } = await params
  if (!isPracticeLogType(type)) {
    return NextResponse.json({ error: 'Unknown practice log type.' }, { status: 400 })
  }

  try {
    const dates = await store.practiceLog.getDatesAsync(type)
    return NextResponse.json({ dates })
  } catch (err) {
    console.error('[/api/practice-log] Failed to read practice log:', err)
    return NextResponse.json({ error: 'Kon oefenlog niet laden.' }, { status: 500 })
  }
}

export async function POST(req: NextRequest, { params }: { params: Promise<{ type: string }> }) {
  const current = await requireUserAsync()
  if (current.response) return current.response
  const { store } = current

  const { type } = await params
  if (!isPracticeLogType(type)) {
    return NextResponse.json({ error: 'Unknown practice log type.' }, { status: 400 })
  }

  let body: { date?: unknown }
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body.' }, { status: 400 })
  }

  if (typeof body.date !== 'string' || !isValidIsoDate(body.date)) {
    return NextResponse.json({ error: 'date must be in YYYY-MM-DD format.' }, { status: 400 })
  }

  try {
    const dates = await store.practiceLog.markDateAsync(type, body.date)
    return NextResponse.json({ dates })
  } catch (err) {
    console.error('[/api/practice-log] Failed to mark practiced date:', err)
    return NextResponse.json({ error: 'Kon oefenlog niet opslaan.' }, { status: 500 })
  }
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ type: string }> }) {
  const current = await requireUserAsync()
  if (current.response) return current.response
  const { store } = current

  const { type } = await params
  if (!isPracticeLogType(type)) {
    return NextResponse.json({ error: 'Unknown practice log type.' }, { status: 400 })
  }

  let body: { date?: unknown }
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body.' }, { status: 400 })
  }

  if (typeof body.date !== 'string' || !isValidIsoDate(body.date)) {
    return NextResponse.json({ error: 'date must be in YYYY-MM-DD format.' }, { status: 400 })
  }

  try {
    const dates = await store.practiceLog.unmarkDateAsync(type, body.date)
    return NextResponse.json({ dates })
  } catch (err) {
    console.error('[/api/practice-log] Failed to unmark practiced date:', err)
    return NextResponse.json({ error: 'Kon oefenlog niet bijwerken.' }, { status: 500 })
  }
}
