import { useCallback, useEffect, useState } from 'react'
import type { VocabularyPicture } from '../types'
import { shuffleArray } from '../lib/shuffle'
import { insertLater, randomRequeueGap } from '../lib/requeue'
import { useCardCountdown } from './useCardCountdown'

// Infinity practices every picture of the chosen topic(s).
export const PICTURE_PRACTICE_SIZE = Infinity
export const PICTURE_PRACTICE_SIZE_OPTIONS = [1, 3, 5, 10, Infinity]
export const PICTURE_PRACTICE_SIZE_STORAGE_KEY = 'afbeeldingen-practice-size'
export const SECONDS_PER_PICTURE = 60
// A picture I got wrong comes back after 2 or 3 other pictures.
export const REQUEUE_GAP = { min: 2, max: 3 }

// Describe each picture out loud against the clock, see its meaning, then mark it Fout or Goed.
export function usePicturePractice(onPractice?: () => void) {
  const [size, setSizeState] = useState(PICTURE_PRACTICE_SIZE)
  const [queue, setQueue] = useState<VocabularyPicture[]>([])
  const [index, setIndex] = useState(0)
  const [revealed, setRevealed] = useState(false)
  const [finished, setFinished] = useState(false)
  // First answer per picture id: a picture that comes back doesn't change the score.
  const [firstTry, setFirstTry] = useState<Record<string, boolean>>({})

  const active = queue.length > 0
  const current = active && !finished ? queue[index] : null
  const countdown = useCardCountdown(SECONDS_PER_PICTURE, !!current && !revealed)

  useEffect(() => {
    try {
      const stored = Number(localStorage.getItem(PICTURE_PRACTICE_SIZE_STORAGE_KEY))
      if (PICTURE_PRACTICE_SIZE_OPTIONS.includes(stored)) setSizeState(stored)
    } catch {
      // localStorage unavailable — keep the default.
    }
  }, [])

  const setSize = useCallback((next: number) => {
    setSizeState(next)
    try {
      localStorage.setItem(PICTURE_PRACTICE_SIZE_STORAGE_KEY, String(next))
    } catch {
      // Setting just won't persist across reloads.
    }
  }, [])

  useEffect(() => {
    if (countdown.expired) setRevealed(true)
  }, [countdown.expired])

  const { restart } = countdown
  const startCard = useCallback(() => {
    setRevealed(false)
    restart()
  }, [restart])

  // Returns the picked pictures, so their texts can be loaded.
  const start = (pictures: VocabularyPicture[]): VocabularyPicture[] => {
    const picked = shuffleArray(pictures).slice(0, size)
    if (picked.length === 0) return []
    setQueue(picked)
    setIndex(0)
    setFirstTry({})
    setFinished(false)
    startCard()
    return picked
  }

  const stop = () => {
    setQueue([])
    setFinished(false)
  }

  const reveal = useCallback(() => {
    if (current) setRevealed(true)
  }, [current])

  const markAndNext = useCallback((correct: boolean) => {
    if (!current || !revealed) return
    onPractice?.()
    setFirstTry(prev => current.id in prev ? prev : { ...prev, [current.id]: correct })
    const nextQueue = correct ? queue : insertLater(queue, index, randomRequeueGap(REQUEUE_GAP.min, REQUEUE_GAP.max), current)
    setQueue(nextQueue)
    if (index + 1 >= nextQueue.length) {
      setFinished(true)
      return
    }
    setIndex(index + 1)
    startCard()
  }, [current, revealed, queue, index, onPractice, startCard])

  // Drops the current picture from the round without counting it, e.g. after it was deleted.
  const removeCurrent = useCallback(() => {
    if (!current) return
    const rest = queue.filter((_, i) => i !== index)
    setQueue(rest)
    if (rest.length === 0) return
    if (index >= rest.length) {
      setFinished(true)
      return
    }
    startCard()
  }, [current, queue, index, startCard])

  const results = Object.values(firstTry)

  return {
    active, finished, current, cardIndex: index, queueLength: queue.length, revealed,
    secondsLeft: countdown.secondsLeft,
    score: results.filter(Boolean).length,
    total: results.length,
    size, setSize, start, stop, reveal, markAndNext, removeCurrent,
  }
}
