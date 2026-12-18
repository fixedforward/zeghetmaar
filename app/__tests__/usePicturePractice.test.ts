import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { renderHook, act } from '@testing-library/react'
import { usePicturePractice, PICTURE_PRACTICE_SIZE_STORAGE_KEY, SECONDS_PER_PICTURE } from '../hooks/usePicturePractice'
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

  it('starts with 3 random pictures and returns them', () => {
    const { result } = renderHook(() => usePicturePractice())
    let picked: VocabularyPicture[] = []

    act(() => { picked = result.current.start(pictures) })

    expect(picked).toHaveLength(3)
    expect(result.current.queueLength).toBe(3)
    expect(result.current.current).toBe(picked[0])
    expect(result.current.revealed).toBe(false)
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

    act(() => { result.current.next() })
    expect(result.current.finished).toBe(false)
    expect(onPractice).not.toHaveBeenCalled()

    act(() => { result.current.reveal() })
    act(() => { result.current.next() })

    expect(onPractice).toHaveBeenCalledOnce()
    expect(result.current.finished).toBe(true)
    expect(localStorage.getItem(PICTURE_PRACTICE_SIZE_STORAGE_KEY)).toBe('1')
  })

  it('does not start without pictures', () => {
    const { result } = renderHook(() => usePicturePractice())

    act(() => { result.current.start([]) })

    expect(result.current.active).toBe(false)
  })
})
