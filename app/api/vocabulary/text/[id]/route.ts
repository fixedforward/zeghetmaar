import { NextRequest, NextResponse } from 'next/server'
import { requireUserAsync } from '@/app/lib/currentUser'
import { isDriveId } from '@/app/lib/driveFolder'
import { readVocabularyTextAsync } from '@/app/lib/driveVocabularyStore'

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const current = await requireUserAsync()
  if (current.response) return current.response

  const { id } = await params
  if (!isDriveId(id)) return NextResponse.json({ error: 'Ongeldig bestand.' }, { status: 400 })

  try {
    const text = await readVocabularyTextAsync(id)
    if (text === null) return NextResponse.json({ error: 'Geen .txt-bestand.' }, { status: 415 })
    return NextResponse.json({ text })
  } catch (err) {
    const status = (err as { response?: { status?: number } }).response?.status
    console.error('[/api/vocabulary/text/[id]] Failed to read text:', err)
    return NextResponse.json({ error: 'Kon de uitleg niet laden.' }, { status: status === 404 ? 404 : 500 })
  }
}
