import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { renderHook, act } from '@testing-library/react'
import { usePicturePractice, PICTURE_PRACTICE_SIZE_STORAGE_KEY, SECONDS_PER_PICTURE } from '../hooks/usePicturePractice'
import * as requeue from '../lib/requeue'
import type { VocabularyPicture } from '../types'

const picture = (n: number): VocabularyPicture => ({ id: `p${n}`, name: `${n}.jpg`, topic: 'Keuken', textFileId: null })
const pictures = Array.from({ length: 8 }, (_, i) => picture(i + 1))

describe('usePicturePractice', () => {
  beforeEach(() => {
    localStorage.clear()
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('starts with all pictures in random order by default and returns them', () => {
    const { result } = renderHook(() => usePicturePractice())
    let picked: VocabularyPicture[] = []

    act(() => { picked = result.current.start(pictures) })

    expect(picked).toHaveLength(8)
    expect(result.current.queueLength).toBe(8)
    expect(result.current.current).toBe(picked[0])
    expect(result.current.revealed).toBe(false)
  })

  it('remembers alle', () => {
    localStorage.setItem(PICTURE_PRACTICE_SIZE_STORAGE_KEY, '3')
    const { result } = renderHook(() => usePicturePractice())

    act(() => { result.current.setSize(Infinity) })
    const { result: later } = renderHook(() => usePicturePractice())

    expect(later.current.size).toBe(Infinity)
  })

  it('uses the remembered number of pictures', () => {
    localStorage.setItem(PICTURE_PRACTICE_SIZE_STORAGE_KEY, '5')
    const { result } = renderHook(() => usePicturePractice())

    act(() => { result.current.start(pictures) })

    expect(result.current.queueLength).toBe(5)
  })

  it('shows the meaning by itself when time is up', () => {
    const { result } = renderHook(() => usePicturePractice())
    act(() => { result.current.start(pictures) })

    act(() => { vi.advanceTimersByTime(SECONDS_PER_PICTURE * 1000 + 500) })

    expect(result.current.revealed).toBe(true)
  })

  it('goes to the next picture only after the meaning is shown, marks the day and finishes', () => {
    const onPractice = vi.fn()
    const { result } = renderHook(() => usePicturePractice(onPractice))
    act(() => { result.current.setSize(1) })
    act(() => { result.current.start(pictures) })

    act(() => { result.current.markAndNext(true) })
    expect(result.current.finished).toBe(false)
    expect(onPractice).not.toHaveBeenCalled()

    act(() => { result.current.reveal() })
    act(() => { result.current.markAndNext(true) })

    expect(onPractice).toHaveBeenCalledOnce()
    expect(result.current.finished).toBe(true)
    expect(localStorage.getItem(PICTURE_PRACTICE_SIZE_STORAGE_KEY)).toBe('1')
  })

  it('removes the current picture without counting it and stays on the same place', () => {
    const onPractice = vi.fn()
    const { result } = renderHook(() => usePicturePractice(onPractice))
    act(() => { result.current.setSize(3) })
    let picked: VocabularyPicture[] = []
    act(() => { picked = result.current.start(pictures) })

    act(() => { result.current.removeCurrent() })

    expect(result.current.queueLength).toBe(2)
    expect(result.current.current).toBe(picked[1])
    expect(result.current.finished).toBe(false)
    expect(onPractice).not.toHaveBeenCalled()
  })

  it('finishes when the last picture is removed, and stops when none are left', () => {
    const { result } = renderHook(() => usePicturePractice())
    act(() => { result.current.setSize(1) })
    act(() => { result.current.start(pictures) })

    act(() => { result.current.removeCurrent() })
    expect(result.current.active).toBe(false)

    act(() => { result.current.setSize(3) })
    act(() => { result.current.start(pictures) })
    act(() => { result.current.reveal() })
    act(() => { result.current.markAndNext(true) })
    act(() => { result.current.reveal() })
    act(() => { result.current.markAndNext(true) })
    act(() => { result.current.removeCurrent() })

    expect(result.current.finished).toBe(true)
    expect(result.current.queueLength).toBe(2)
  })

  it('brings a wrong picture back after 2 or 3 others and keeps the first answer as the score', () => {
    const gap = vi.spyOn(requeue, 'randomRequeueGap').mockReturnValue(2)
    const { result } = renderHook(() => usePicturePractice())
    act(() => { result.current.setSize(5) })
    let picked: VocabularyPicture[] = []
    act(() => { picked = result.current.start(pictures) })

    act(() => { result.current.reveal() })
    act(() => { result.current.markAndNext(false) })

    expect(gap).toHaveBeenCalledWith(2, 3)
    expect(result.current.queueLength).toBe(6)
    for (const expected of [picked[1], picked[2], picked[0]]) {
      expect(result.current.current).toBe(expected)
      act(() => { result.current.reveal() })
      act(() => { result.current.markAndNext(true) })
    }
    expect(result.current.score).toBe(2)
    expect(result.current.total).toBe(3)
    gap.mockRestore()
  })

  it('does not start without pictures', () => {
    const { result } = renderHook(() => usePicturePractice())

    act(() => { result.current.start([]) })

    expect(result.current.active).toBe(false)
  })
})
