import { NextResponse } from 'next/server'
import { requireUserAsync } from '@/app/lib/currentUser'

export async function GET() {
  const current = await requireUserAsync()
  if (current.response) return current.response
  return NextResponse.json({
    email: current.user.email,
    isAdmin: current.user.isAdmin,
    hasPassword: current.user.hasPassword === true,
  })
}
