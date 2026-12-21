import { NextRequest, NextResponse } from 'next/server'
import { requireUserAsync } from '@/app/lib/currentUser'
import { isDriveId, isInsideFolderAsync } from '@/app/lib/driveFolder'
import { getListeningLessonAsync } from '@/app/lib/driveListeningStore'
import { requireUserFoldersAsync } from '@/app/lib/userFolders'

export async function GET(req: NextRequest, { params }: { params: Promise<{ folderId: string }> }) {
  const current = await requireUserAsync()
  if (current.response) return current.response

  const { folderId } = await params
  const fileId = req.nextUrl.searchParams.get('file') ?? ''
  if (!isDriveId(folderId) || !isDriveId(fileId)) {
    return NextResponse.json({ error: 'Ongeldige map of bestand.' }, { status: 400 })
  }

  const userFolders = await requireUserFoldersAsync(current.user)
  if ('response' in userFolders) return userFolders.response
  const { folders } = userFolders

  try {
    if (!(await isInsideFolderAsync(folderId, folders.listening))) {
      return NextResponse.json({ error: 'Video of audio niet gevonden in deze map.' }, { status: 404 })
    }
    const lesson = await getListeningLessonAsync(folderId, fileId)
    if (!lesson) return NextResponse.json({ error: 'Video of audio niet gevonden in deze map.' }, { status: 404 })
    return NextResponse.json(lesson)
  } catch (err) {
    console.error('[/api/luisteren/lessons/[folderId]] Failed to load lesson:', err)
    return NextResponse.json({ error: 'Kon les niet laden.' }, { status: 500 })
  }
}
