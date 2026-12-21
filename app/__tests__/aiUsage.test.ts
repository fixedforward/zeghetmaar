// @vitest-environment node
import { describe, it, expect, vi } from 'vitest'
import { AI_DAILY_LIMIT, AI_LIMIT_REACHED, aiLimitResponseAsync, amsterdamDateIso } from '../lib/aiUsage'
import { TEST_USER } from './helpers/currentUserMock'
import type { UserStore } from '../lib/store/types'

const storeWith = (tryUseAsync: (date: string, limit: number) => Promise<boolean>) =>
  ({ aiUsage: { tryUseAsync } }) as unknown as UserStore

describe('AI_DAILY_LIMIT', () => {
  it('is 50', () => {
    expect(AI_DAILY_LIMIT).toBe(50)
  })
})

describe('amsterdamDateIso', () => {
  it('moves to the next day after 23:00 UTC in winter', () => {
    expect(amsterdamDateIso(new Date('2026-12-31T23:30:00Z'))).toBe('2027-01-01')
  })

  it('moves to the next day after 22:00 UTC in summer', () => {
    expect(amsterdamDateIso(new Date('2026-07-01T22:30:00Z'))).toBe('2026-07-02')
  })

  it('stays on the same day before midnight in Amsterdam', () => {
    expect(amsterdamDateIso(new Date('2026-07-01T21:30:00Z'))).toBe('2026-07-01')
  })
})

describe('aiLimitResponseAsync', () => {
  const now = new Date('2026-12-31T23:30:00Z')

  it('counts one call for the Amsterdam date against the daily limit and lets it through', async () => {
    const tryUseAsync = vi.fn().mockResolvedValue(true)

    expect(await aiLimitResponseAsync(TEST_USER, storeWith(tryUseAsync), now)).toBeNull()

    expect(tryUseAsync).toHaveBeenCalledExactlyOnceWith('2027-01-01', AI_DAILY_LIMIT)
  })

  it('answers 429 with the limit message when the day is full', async () => {
    const res = await aiLimitResponseAsync(TEST_USER, storeWith(vi.fn().mockResolvedValue(false)), now)

    expect(res?.status).toBe(429)
    expect(await res?.json()).toEqual({ error: AI_LIMIT_REACHED })
  })

  it('has no limit for the admin and does not count', async () => {
    const tryUseAsync = vi.fn().mockResolvedValue(false)

    expect(await aiLimitResponseAsync({ ...TEST_USER, isAdmin: true }, storeWith(tryUseAsync), now)).toBeNull()

    expect(tryUseAsync).not.toHaveBeenCalled()
  })
})
