import { NextResponse } from 'next/server'
import { requireAdminAsync } from '@/app/lib/currentUser'
import { driveFolderUrl } from '@/app/lib/chatgpt'
import { requireUserFoldersAsync } from '@/app/lib/userFolders'

// The Drive link of the pictures folder, for the ChatGPT prompt that adds new pictures.
export async function GET() {
  const current = await requireAdminAsync()
  if (current.response) return current.response

  const userFolders = await requireUserFoldersAsync(current.user)
  if ('response' in userFolders) return userFolders.response
  const { folders } = userFolders

  return NextResponse.json({ url: driveFolderUrl(folders.vocabulary) })
}
