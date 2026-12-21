import { NextResponse } from 'next/server'
import { requireUserAsync } from '@/app/lib/currentUser'
import { driveFolderUrl } from '@/app/lib/chatgpt'
import { getVocabularyFolderId, VOCABULARY_FOLDER_NOT_SET } from '@/app/lib/driveVocabularyStore'

// The Drive link of the pictures folder, for the ChatGPT prompt that adds new pictures.
export async function GET() {
  const current = await requireUserAsync()
  if (current.response) return current.response

  const folderId = getVocabularyFolderId()
  if (!folderId) return NextResponse.json({ error: VOCABULARY_FOLDER_NOT_SET }, { status: 501 })

  return NextResponse.json({ url: driveFolderUrl(folderId) })
}
