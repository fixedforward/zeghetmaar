import { NextResponse } from 'next/server'
import { auth } from '@/auth'
import { driveFolderUrl } from '@/app/lib/chatgpt'
import { getVocabularyFolderId, VOCABULARY_FOLDER_NOT_SET } from '@/app/lib/driveVocabularyStore'

// The Drive link of the pictures folder, for the ChatGPT prompt that adds new pictures.
export async function GET() {
  const session = await auth()
  if (!session) return NextResponse.json({ error: 'Login om feature te gebruiken.' }, { status: 401 })

  const folderId = getVocabularyFolderId()
  if (!folderId) return NextResponse.json({ error: VOCABULARY_FOLDER_NOT_SET }, { status: 501 })

  return NextResponse.json({ url: driveFolderUrl(folderId) })
}
