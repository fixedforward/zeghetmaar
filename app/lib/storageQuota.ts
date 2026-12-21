import { NextResponse } from 'next/server'
import { getFolderUsageBytesAsync } from './driveFolder'
import type { AppUser, UserDriveFolders } from './store/types'

export const STORAGE_LIMIT_BYTES = 3 * 1024 ** 3
export const STORAGE_FULL = 'Je opslag is vol (3 GB). Verwijder eerst iets.'

export async function storageFullResponseAsync(user: AppUser, folders: UserDriveFolders, extraBytes: number): Promise<NextResponse | null> {
  if (user.isAdmin) return null
  const used = await getFolderUsageBytesAsync(folders.root, [folders.bin])
  if (used + extraBytes <= STORAGE_LIMIT_BYTES) return null
  return NextResponse.json({ error: STORAGE_FULL }, { status: 413 })
}
