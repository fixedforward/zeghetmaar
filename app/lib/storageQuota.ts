import type { NextResponse } from 'next/server'
import type { UserDriveFolders } from './store/types'

export const STORAGE_LIMIT_BYTES = 3 * 1024 ** 3
export const STORAGE_FULL = 'Je opslag is vol (3 GB). Verwijder eerst iets.'

export async function storageFullResponseAsync(_folders: UserDriveFolders, _extraBytes: number): Promise<NextResponse | null> {
  throw new Error('Not implemented')
}
