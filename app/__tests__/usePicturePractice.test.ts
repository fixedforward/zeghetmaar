import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { renderHook, act } from '@testing-library/react'
import { usePicturePractice, SECONDS_PER_PICTURE } from '../hooks/usePicturePractice'
import * as requeue from '../lib/requeue'
import { createPreferencesServer } from './helpers/preferencesServer'
import type { VocabularyPicture } from '../types'
import type { UserPreferences } from '../lib/store/types'

vi.mock('next-auth/react', () => ({ useSession: () => ({ status: 'authenticated', data: { user: { email: 'ann@example.com' } } }) }))

const picture = (n: number): VocabularyPicture => ({ id: `p${n}`, name: `${n}.jpg`, topic: 'Keuken', textFileId: null })
const pictures = Array.from({ length: 8 }, (_, i) => picture(i + 1))

async function flushAsync() {
  for (let i = 0; i < 3; i++) await act(async () => { await vi.advanceTimersByTimeAsync(0) })
}

function renderPractice(preferences: UserPreferences = {}, onPractice?: () => void) {
  const server = createPreferencesServer(preferences)
  return { ...renderHook(() => usePicturePractice(onPractice), { wrapper: server.wrapper }), puts: server.puts }
}

describe('usePicturePractice', () => {
  beforeEach(() => {
    localStorage.clear()
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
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

  it('remembers alle on the server', async () => {
    const { result } = renderPractice({ picturePracticeSize: 3 })
    await flushAsync()
    expect(result.current.size).toBe(3)

    act(() => { result.current.setSize(Infinity) })

    expect(result.current.size).toBe(Infinity)
  })

  it('saves alle as 0 and reads 0 as alle', async () => {
    const { result, puts } = renderPractice({ picturePracticeSize: 3 })
    await flushAsync()

    act(() => { result.current.setSize(Infinity) })
    await flushAsync()
    expect(puts()).toEqual([{ picturePracticeSize: 0 }])

    const { result: later } = renderPractice({ picturePracticeSize: 0 })
    await flushAsync()
    expect(later.current.size).toBe(Infinity)
  })

  it('saves the chosen number on the server', async () => {
    const { result, puts } = renderPractice()
    await flushAsync()

    act(() => { result.current.setSize(5) })
    await flushAsync()

    expect(puts()).toEqual([{ picturePracticeSize: 5 }])
  })

  it('ignores a saved number that is not an option', async () => {
    const { result } = renderPractice({ picturePracticeSize: 7 })
    await flushAsync()

    expect(result.current.size).toBe(Infinity)
  })

  it('uses the number of pictures saved on the server', async () => {
    const { result } = renderPractice({ picturePracticeSize: 5 })
    await flushAsync()

    act(() => { result.current.start(pictures) })

    expect(result.current.queueLength).toBe(5)
  })

  it('shows the meaning by itself when time is up', () => {
    const { result } = renderHook(() => usePicturePractice())
    act(() => { result.current.start(pictures) })

    act(() => { vi.advanceTimersByTime(SECONDS_PER_PICTURE * 1000 + 500) })

    expect(result.current.revealed).toBe(true)
  })

  it('goes to the next picture only after the meaning is shown, marks the day and finishes', async () => {
    const onPractice = vi.fn()
    const { result, puts } = renderPractice({}, onPractice)
    await flushAsync()
    act(() => { result.current.setSize(1) })
    act(() => { result.current.start(pictures) })

    act(() => { result.current.markAndNext(true) })
    expect(result.current.finished).toBe(false)
    expect(onPractice).not.toHaveBeenCalled()

    act(() => { result.current.reveal() })
    act(() => { result.current.markAndNext(true) })

    expect(onPractice).toHaveBeenCalledOnce()
    expect(result.current.finished).toBe(true)
    await flushAsync()
    expect(puts()).toEqual([{ picturePracticeSize: 1 }])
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
