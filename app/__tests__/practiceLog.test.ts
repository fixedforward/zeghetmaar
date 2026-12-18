import { describe, it, expect } from 'vitest'
import {
  isValidIsoDate,
  isPracticeLogType,
  isoDateToYearDay,
  yearDayToIsoDate,
  computeFullStreak,
} from '../lib/practiceLog'

describe('isValidIsoDate', () => {
  it('accepts YYYY-MM-DD', () => {
    expect(isValidIsoDate('2026-09-19')).toBe(true)
  })

  it('rejects other formats', () => {
    expect(isValidIsoDate('19-09-2026')).toBe(false)
    expect(isValidIsoDate('2026/09/19')).toBe(false)
    expect(isValidIsoDate('not a date')).toBe(false)
    expect(isValidIsoDate('')).toBe(false)
  })
})

describe('isoDateToYearDay / yearDayToIsoDate', () => {
  it('round-trips Jan 1st as day 0', () => {
    expect(isoDateToYearDay('2026-01-01')).toEqual({ year: 2026, day: 0 })
    expect(yearDayToIsoDate(2026, 0)).toBe('2026-01-01')
  })

  it('round-trips an arbitrary date', () => {
    const { year, day } = isoDateToYearDay('2026-09-19')
    expect(year).toBe(2026)
    expect(yearDayToIsoDate(year, day)).toBe('2026-09-19')
  })

  it('round-trips Dec 31st in a leap year', () => {
    const { year, day } = isoDateToYearDay('2028-12-31')
    expect(day).toBe(365) // leap year has a day 365 (366 days total)
    expect(yearDayToIsoDate(year, day)).toBe('2028-12-31')
  })

  it('throws on an invalid date string', () => {
    expect(() => isoDateToYearDay('not-a-date')).toThrow()
  })
})

describe('computeFullStreak', () => {
  it('returns 0 for no date sets', () => {
    expect(computeFullStreak([], '2026-09-24')).toBe(0)
  })

  it('returns 0 when today is missing from any set', () => {
    const a = new Set(['2026-09-23'])
    const b = new Set(['2026-09-23', '2026-09-24'])
    expect(computeFullStreak([a, b], '2026-09-24')).toBe(0)
  })

  it('counts consecutive days present in every set, stopping at the first gap', () => {
    const a = new Set(['2026-09-22', '2026-09-23', '2026-09-24'])
    const b = new Set(['2026-09-23', '2026-09-24'])
    // 2026-09-22 is missing from b, so the streak stops after the 23rd/24th.
    expect(computeFullStreak([a, b], '2026-09-24')).toBe(2)
  })

  it('crosses a year boundary correctly', () => {
    const a = new Set(['2025-12-31', '2026-01-01'])
    expect(computeFullStreak([a], '2026-01-01')).toBe(2)
  })

  it('treats a single fully-checked-off set as one streak', () => {
    const a = new Set(['2026-09-24'])
    expect(computeFullStreak([a], '2026-09-24')).toBe(1)
  })
})

describe('isPracticeLogType', () => {
  it('accepts taaleilanden and no longer accepts the removed fouten log', () => {
    expect(isPracticeLogType('taaleilanden')).toBe(true)
    expect(isPracticeLogType('fouten')).toBe(false)
  })
})
