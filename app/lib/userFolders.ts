import type { NextResponse } from 'next/server'
import type { AppUser, UserDriveFolders } from './store/types'

export const USER_FOLDER_NAMES = { listening: 'Luisteren', vocabulary: 'Afbeeldingen', bin: 'Afvalbak' } as const

export const USERS_FOLDER_NOT_SET = 'De gebruikersmap is niet ingesteld (database.googleUsersFolder).'

export class DriveNotConnectedError extends Error {}

export class UsersFolderNotSetError extends Error {}

export async function ensureUserFoldersAsync(_user: AppUser): Promise<UserDriveFolders> {
  throw new Error('Not implemented')
}

export async function requireUserFoldersAsync(_user: AppUser): Promise<{ folders: UserDriveFolders } | { response: NextResponse }> {
  throw new Error('Not implemented')
}
