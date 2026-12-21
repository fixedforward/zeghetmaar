import { NextResponse } from 'next/server'
import { requireUserAsync } from '@/app/lib/currentUser'
import { getHardToHearVideosAsync, getListeningRootFolderId } from '@/app/lib/driveListeningStore'

export async function GET() {
  const current = await requireUserAsync()
  if (current.response) return current.response

  const rootFolderId = getListeningRootFolderId()
  if (!rootFolderId) return NextResponse.json({ error: 'Luisteren-map is niet geconfigureerd.' }, { status: 501 })

  try {
    return NextResponse.json({ videos: await getHardToHearVideosAsync(rootFolderId, current.store.hardToHear) })
  } catch (err) {
    console.error('[/api/luisteren/hard-to-hear/videos] Failed to list videos:', err)
    return NextResponse.json({ error: 'Kon de video\'s niet laden.' }, { status: 500 })
  }
}
