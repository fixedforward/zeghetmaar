export const PRACTICE_LOG_TYPES = ['oefensessie', 'quiz', 'cloze', 'taaleilanden', 'artikelen', 'luisteren', 'schrijven', 'voorzetsels', 'actiebeschrijving', 'afbeeldingen'] as const
export type PracticeLogType = (typeof PRACTICE_LOG_TYPES)[number]

export function isPracticeLogType(value: string): value is PracticeLogType {
  return (PRACTICE_LOG_TYPES as readonly string[]).includes(value)
}

const ISO_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/

export function isValidIsoDate(date: string): boolean {
  return ISO_DATE_RE.test(date)
}

export function assertValidIsoDate(date: string): void {
  if (!isValidIsoDate(date)) throw new Error('date must be in YYYY-MM-DD format.')
}

export function isoDateToYearDay(date: string): { year: number; day: number } {
  const match = date.match(ISO_DATE_RE)
  if (!match) throw new Error('date must be in YYYY-MM-DD format.')
  const [, y, m, d] = match
  const year = Number(y)
  const startOfYear = Date.UTC(year, 0, 1)
  const target = Date.UTC(year, Number(m) - 1, Number(d))
  return { year, day: Math.round((target - startOfYear) / 86400000) }
}

export function yearDayToIsoDate(year: number, day: number): string {
  const date = new Date(Date.UTC(year, 0, 1) + day * 86400000)
  return date.toISOString().slice(0, 10)
}

// Counts consecutive days, ending at (and including) todayIso, where every
// given set has that date — i.e. every checklist item was checked off. Stops
// at the first day any set is missing the date, including today itself.
export function computeFullStreak(dateSets: Set<string>[], todayIso: string): number {
  if (dateSets.length === 0) return 0
  let streak = 0
  let cursor = todayIso
  while (dateSets.every(set => set.has(cursor))) {
    streak++
    const { year, day } = isoDateToYearDay(cursor)
    cursor = yearDayToIsoDate(year, day - 1)
  }
  return streak
}
