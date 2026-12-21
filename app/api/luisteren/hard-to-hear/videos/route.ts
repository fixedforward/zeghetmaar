import { NextResponse } from 'next/server'
import { requireUserAsync } from '@/app/lib/currentUser'
import { getHardToHearVideosAsync } from '@/app/lib/driveListeningStore'
import { requireUserFoldersAsync } from '@/app/lib/userFolders'

export async function GET() {
  const current = await requireUserAsync()
  if (current.response) return current.response

  const userFolders = await requireUserFoldersAsync(current.user)
  if ('response' in userFolders) return userFolders.response
  const { folders } = userFolders

  try {
    return NextResponse.json({ videos: await getHardToHearVideosAsync(folders.listening, current.store.hardToHear) })
  } catch (err) {
    console.error('[/api/luisteren/hard-to-hear/videos] Failed to list videos:', err)
    return NextResponse.json({ error: 'Kon de video\'s niet laden.' }, { status: 500 })
  }
}
