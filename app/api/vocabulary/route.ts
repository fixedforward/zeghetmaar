import { NextResponse } from 'next/server'
import { auth } from '@/auth'
import { getVocabularyFolderId, getVocabularyTopicsAsync } from '@/app/lib/driveVocabularyStore'

export async function GET() {
  const session = await auth()
  if (!session) return NextResponse.json({ error: 'Login om feature te gebruiken.' }, { status: 401 })

  const folderId = getVocabularyFolderId()
  if (!folderId) {
    return NextResponse.json({ error: 'De afbeeldingenmap is niet ingesteld (database.googleVocabularyFolder).' }, { status: 501 })
  }

  try {
    return NextResponse.json(await getVocabularyTopicsAsync(folderId))
  } catch (err) {
    console.error('[/api/vocabulary] Failed to list the vocabulary folder:', err)
    return NextResponse.json({ error: 'Kon de afbeeldingenmap niet laden.' }, { status: 500 })
  }
}
