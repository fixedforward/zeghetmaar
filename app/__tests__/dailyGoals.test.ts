import { describe, it, expect } from 'vitest'
import { chatGptGoalsFor, currentStreak, dailyGoalsFor, goalPracticedDays, mergeDates, weekDates } from '../lib/dailyGoals'

const noDates = () => ({
  quiz: new Set<string>(), cloze: new Set<string>(), oefensessie: new Set<string>(), taaleilanden: new Set<string>(), artikelen: new Set<string>(), luisteren: new Set<string>(),
  afbeeldingen: new Set<string>(), schrijven: new Set<string>(), actiebeschrijving: new Set<string>(),
})

describe('dailyGoalsFor', () => {
  it('has Taaleilanden and Afbeeldingen as tab goals, each done when its own log has today', () => {
    const dates = { ...noDates(), taaleilanden: new Set(['2026-11-10']), cloze: new Set(['2026-11-10']) }
    expect(dailyGoalsFor(dates, '2026-11-10')).toEqual([
      { tab: 'taaleilanden', done: true },
      { tab: 'afbeeldingen', done: false },
    ])
  })
})

describe('chatGptGoalsFor', () => {
  it('has the writing and action-description exercises, each done only when its own log has today', () => {
    const dates = { ...noDates(), actiebeschrijving: new Set(['2026-11-10']), schrijven: new Set(['2026-11-09']) }
    expect(chatGptGoalsFor(dates, '2026-11-10')).toEqual([
      { type: 'schrijven', label: 'Schrijfoefening in ChatGPT', done: false },
      { type: 'actiebeschrijving', label: 'Actiebeschrijvingsoefening in ChatGPT', done: true },
    ])
  })
})

describe('goalPracticedDays', () => {
  it('counts only the days a daily goal was done, not the other day counters', () => {
    const dates = {
      ...noDates(),
      taaleilanden: new Set(['2026-11-08']),
      afbeeldingen: new Set(['2026-11-06']),
      schrijven: new Set(['2026-11-09']),
      actiebeschrijving: new Set(['2026-11-09']),
      quiz: new Set(['2026-11-10']),
      luisteren: new Set(['2026-11-07']),
    }
    expect([...goalPracticedDays(dates)].sort()).toEqual(['2026-11-06', '2026-11-08', '2026-11-09'])
  })
})

describe('mergeDates', () => {
  it('keeps every date once', () => {
    expect([...mergeDates([new Set(['2026-11-09', '2026-11-10']), new Set(['2026-11-10'])])].sort()).toEqual(['2026-11-09', '2026-11-10'])
  })
})

describe('currentStreak', () => {
  it('counts the days in a row up to today', () => {
    expect(currentStreak(new Set(['2026-11-08', '2026-11-09', '2026-11-10']), '2026-11-10')).toBe(3)
  })

  it('still counts back from yesterday when today is not done yet', () => {
    expect(currentStreak(new Set(['2026-11-08', '2026-11-09']), '2026-11-10')).toBe(2)
  })

  it('stops at the first day without practice', () => {
    expect(currentStreak(new Set(['2026-11-06', '2026-11-09', '2026-11-10']), '2026-11-10')).toBe(2)
  })

  it('is 0 when neither today nor yesterday was practiced', () => {
    expect(currentStreak(new Set(['2026-11-08']), '2026-11-10')).toBe(0)
  })

  it('carries on across a month end', () => {
    expect(currentStreak(new Set(['2026-10-31', '2026-11-01']), '2026-11-01')).toBe(2)
  })
})

describe('weekDates', () => {
  it('gives Monday to Sunday of the week holding a Tuesday', () => {
    expect(weekDates('2026-11-10')).toEqual([
      '2026-11-09', '2026-11-10', '2026-11-11', '2026-11-12', '2026-11-13', '2026-11-14', '2026-11-15',
    ])
  })

  it('puts a Sunday at the end of its week, not the start of the next', () => {
    expect(weekDates('2026-11-15')[0]).toBe('2026-11-09')
    expect(weekDates('2026-11-15')[6]).toBe('2026-11-15')
  })
})
