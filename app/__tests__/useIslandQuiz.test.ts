import { describe, it, expect, vi, beforeEach, afterEach, type MockInstance } from 'vitest'
import { renderHook, act, waitFor } from '@testing-library/react'
import { useIslandQuiz } from '../hooks/useIslandQuiz'
import * as apiClient from '../lib/apiClient'
import type { LanguageIsland } from '../types'

const island = (n: number): LanguageIsland => ({
  id: `i${n}`, english: `phrase ${n}`, options: [`zin ${n}`], createdAt: '2026-01-01T00:00:00.000Z',
})
const islands = [island(1), island(2), island(3)]

let chat: MockInstance<typeof apiClient.chatRequest>

// Questions say which island they're for; an answer with "fout" in it is graded fout.
function fakeClaude(verdict?: string) {
  chat = vi.spyOn(apiClient, 'chatRequest').mockImplementation(async (text, prompt) => (
    prompt.startsWith('Je overhoort')
      ? { response: `Ik denk na. <vraag>Vraag voor ${text}?</vraag>` }
      : { response: `Oordeel: ${verdict ?? (text.includes('fout') ? 'fout' : 'goed')}\nNatuurlijker: ${text}\nFeedback: Prima. (Fine.)` }
  ))
}

async function answer(result: { current: ReturnType<typeof useIslandQuiz> }, text: string) {
  await waitFor(() => expect(result.current.question).not.toBe(''))
  act(() => result.current.setAnswer(text))
  act(() => result.current.check())
  await waitFor(() => expect(result.current.evaluation).not.toBe(''))
}

describe('useIslandQuiz', () => {
  beforeEach(() => {
    vi.spyOn(Math, 'random').mockReturnValue(0.99)
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('asks Claude a question for the first island and gets the next one ready', async () => {
    fakeClaude()
    const { result } = renderHook(() => useIslandQuiz(10))

    act(() => result.current.start(islands))

    const first = result.current.current!
    await waitFor(() => expect(result.current.question).toBe(`Vraag voor ${first.english}?`))
    expect(result.current.queueLength).toBe(3)
    expect(chat).toHaveBeenCalledTimes(2)
    expect(chat.mock.calls[0][1]).toContain(first.options[0])
  })

  it('grades my answer with the question and my options, and reads the verdict', async () => {
    fakeClaude('fout')
    const { result } = renderHook(() => useIslandQuiz(1))
    act(() => result.current.start(islands))

    await answer(result, 'ik ga nu weg')

    const [text, prompt] = chat.mock.calls.at(-1)!
    expect(text).toBe('ik ga nu weg')
    expect(prompt).toContain(`De vraag was: "Vraag voor ${result.current.current!.english}?"`)
    expect(result.current.verdict).toBe(false)
  })

  it('does not grade an empty answer', async () => {
    fakeClaude()
    const { result } = renderHook(() => useIslandQuiz(1))
    act(() => result.current.start(islands))
    await waitFor(() => expect(result.current.question).not.toBe(''))
    const calls = chat.mock.calls.length

    act(() => result.current.check())

    expect(chat.mock.calls.length).toBe(calls)
  })

  it('asks every island once, also after fout, and counts Claude\'s goed', async () => {
    fakeClaude()
    const onPractice = vi.fn()
    const { result } = renderHook(() => useIslandQuiz(3, onPractice))
    act(() => result.current.start(islands))

    for (const text of ['fout antwoord', 'goed antwoord', 'goed antwoord']) {
      await answer(result, text)
      act(() => result.current.next())
    }

    expect(result.current.finished).toBe(true)
    expect(result.current.queueLength).toBe(3)
    expect(onPractice).toHaveBeenCalledTimes(3)
    expect(result.current.score).toBe(2)
    expect(result.current.total).toBe(3)
  })

  it('does not count a grade without a readable verdict as goed', async () => {
    fakeClaude('misschien')
    const { result } = renderHook(() => useIslandQuiz(1))
    act(() => result.current.start(islands))

    await answer(result, 'een antwoord')
    act(() => result.current.next())

    expect(result.current.finished).toBe(true)
    expect(result.current.score).toBe(0)
  })

  it('shows an error and can ask again when Claude fails', async () => {
    chat = vi.spyOn(apiClient, 'chatRequest').mockResolvedValue({ error: 'AI request niet gelukt.' })
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const { result } = renderHook(() => useIslandQuiz(1))
    act(() => result.current.start(islands))

    await waitFor(() => expect(result.current.error).toBe('Kon geen vraag maken.'))

    fakeClaude()
    act(() => result.current.retryQuestion())
    await waitFor(() => expect(result.current.question).not.toBe(''))
    expect(result.current.error).toBeNull()
  })

  it('skips an island without grading it, and does not count it', async () => {
    fakeClaude()
    const { result } = renderHook(() => useIslandQuiz(2))
    act(() => result.current.start(islands.slice(0, 2)))
    await waitFor(() => expect(result.current.question).not.toBe(''))
    const gradesBefore = chat.mock.calls.filter(c => !c[1].startsWith('Je overhoort')).length

    act(() => result.current.skip())
    await answer(result, 'goed antwoord')
    act(() => result.current.next())

    expect(result.current.finished).toBe(true)
    expect(result.current.skipped).toBe(1)
    expect(result.current.score).toBe(1)
    expect(result.current.total).toBe(1)
    expect(chat.mock.calls.filter(c => !c[1].startsWith('Je overhoort')).length).toBe(gradesBefore + 1)
  })
})
