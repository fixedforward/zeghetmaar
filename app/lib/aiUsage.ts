import { NextResponse } from 'next/server'
import type { AppUser, UserStore } from './store/types'

export const AI_DAILY_LIMIT = 50
export const AI_LIMIT_REACHED = 'Je hebt vandaag je limiet van 50 AI-vragen bereikt.'

const AMSTERDAM_DATE = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Amsterdam' })

export function amsterdamDateIso(date: Date): string {
  return AMSTERDAM_DATE.format(date)
}

export async function aiLimitResponseAsync(user: AppUser, store: UserStore, now = new Date()): Promise<NextResponse | null> {
  if (user.isAdmin) return null
  if (await store.aiUsage.tryUseAsync(amsterdamDateIso(now), AI_DAILY_LIMIT)) return null
  return NextResponse.json({ error: AI_LIMIT_REACHED }, { status: 429 })
}
