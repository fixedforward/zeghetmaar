import { NextResponse } from 'next/server'
import { requireUserAsync } from '@/app/lib/currentUser'
import { getListeningTreeAsync } from '@/app/lib/driveListeningStore'
import { requireUserFoldersAsync } from '@/app/lib/userFolders'

export async function GET() {
  const current = await requireUserAsync()
  if (current.response) return current.response

  const userFolders = await requireUserFoldersAsync(current.user)
  if ('response' in userFolders) return userFolders.response
  const { folders } = userFolders

  try {
    return NextResponse.json(await getListeningTreeAsync(folders.listening))
  } catch (err) {
    console.error('[/api/luisteren/tree] Failed to list folder tree:', err)
    return NextResponse.json({ error: 'Kon de luistermap niet laden.' }, { status: 500 })
  }
}
