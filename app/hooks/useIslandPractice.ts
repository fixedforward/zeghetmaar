import { useState, useCallback, useEffect } from 'react'
import type { LanguageIsland } from '../types'
import { pickPracticeIslands } from '../lib/languageIslands'
import { insertLater, randomRequeueGap } from '../lib/requeue'
import { ISLAND_PRACTICE_SIZE_OPTIONS, fromStoredPracticeSize, toStoredPracticeSize } from '../lib/preferences'
import { useCardCountdown } from './useCardCountdown'
import { usePreferences } from './usePreferences'

export const PRACTICE_SIZE = 10
// Infinity practices every island that has options.
export const PRACTICE_SIZE_OPTIONS = ISLAND_PRACTICE_SIZE_OPTIONS
export const SECONDS_PER_CARD = 10

export function useIslandPractice(onPractice?: () => void) {
  const { preferences, loaded, setPreference } = usePreferences()
  const [size, setSizeState] = useState(PRACTICE_SIZE)
  const [queue, setQueue] = useState<LanguageIsland[]>([])
  const [index, setIndex] = useState(0)
  const [revealed, setRevealed] = useState(false)
  // First answer per island id: a card that comes back doesn't change the score.
  const [firstTry, setFirstTry] = useState<Record<string, boolean>>({})
  const [startedAt, setStartedAt] = useState(0)
  const [finishedAt, setFinishedAt] = useState<number | null>(null)

  const active = queue.length > 0
  const finished = finishedAt !== null
  const current = active && !finished ? queue[index] : null
  const countdown = useCardCountdown(SECONDS_PER_CARD, !!current && !revealed)

  const stored = preferences.islandPracticeSize
  useEffect(() => {
    if (!loaded || stored === undefined) return
    const fromServer = fromStoredPracticeSize(stored)
    if (PRACTICE_SIZE_OPTIONS.includes(fromServer)) setSizeState(fromServer)
  }, [loaded, stored])

  const setSize = useCallback((next: number) => {
    setSizeState(next)
    setPreference('islandPracticeSize', toStoredPracticeSize(next))
  }, [setPreference])

  useEffect(() => {
    if (countdown.expired) setRevealed(true)
  }, [countdown.expired])

  const { restart } = countdown
  const startCard = useCallback(() => {
    setRevealed(false)
    restart()
  }, [restart])

  const start = (islands: LanguageIsland[]) => {
    const picked = pickPracticeIslands(islands, size)
    if (picked.length === 0) return
    setQueue(picked)
    setIndex(0)
    setFirstTry({})
    setFinishedAt(null)
    setStartedAt(Date.now())
    startCard()
  }

  const stop = () => {
    setQueue([])
    setFinishedAt(null)
  }

  const reveal = useCallback(() => {
    if (current) setRevealed(true)
  }, [current])

  const markAndNext = useCallback((correct: boolean) => {
    if (!current || !revealed) return
    onPractice?.()
    setFirstTry(prev => current.id in prev ? prev : { ...prev, [current.id]: correct })
    const nextQueue = correct ? queue : insertLater(queue, index, randomRequeueGap(), current)
    setQueue(nextQueue)
    if (index + 1 >= nextQueue.length) {
      setFinishedAt(Date.now())
      return
    }
    setIndex(index + 1)
    startCard()
  }, [current, revealed, queue, index, onPractice, startCard])

  const results = Object.values(firstTry)

  return {
    active, finished, current, cardIndex: index, queueLength: queue.length, revealed, secondsLeft: countdown.secondsLeft,
    score: results.filter(Boolean).length,
    total: results.length,
    totalSeconds: finishedAt === null ? 0 : Math.round((finishedAt - startedAt) / 1000),
    size, setSize, start, stop, reveal, markAndNext,
  }
}
