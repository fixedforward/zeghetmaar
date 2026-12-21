import { NextResponse } from 'next/server'
import { requireAdminAsync } from '@/app/lib/currentUser'
import { store } from '@/app/lib/store'

export async function GET() {
  const current = await requireAdminAsync()
  if (current.response) return current.response

  const bucket = await store.settings.getDriveBucketAsync()
  return NextResponse.json({ email: bucket?.email ?? null })
}
