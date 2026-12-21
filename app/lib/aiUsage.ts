import type { NextResponse } from 'next/server'
import type { AppUser, UserStore } from './store/types'

export const AI_DAILY_LIMIT = 50
export const AI_LIMIT_REACHED = 'Je hebt vandaag je limiet van 50 AI-vragen bereikt.'

export function amsterdamDateIso(date: Date): string {
  throw new Error('Not implemented')
}

export async function aiLimitResponseAsync(user: AppUser, store: UserStore, now = new Date()): Promise<NextResponse | null> {
  throw new Error('Not implemented')
}
