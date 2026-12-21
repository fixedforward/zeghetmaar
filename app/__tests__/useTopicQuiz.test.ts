import { describe, it, expect, vi, afterEach, type MockInstance } from 'vitest'
import { renderHook, act, waitFor } from '@testing-library/react'
import { useTopicQuiz } from '../hooks/useTopicQuiz'
import * as apiClient from '../lib/apiClient'
import type { Note } from '../types'

const note: Note = {
  id: 'n1', title: 'Wensen en spijt', text: 'I wish I had known -> Ik wou dat ik het had geweten',
  createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z',
}

let chat: MockInstance<typeof apiClient.chatRequest>

// The first call writes two sentences; a translation with "fout" in it is graded fout.
function fakeClaude(sentences = '<zin>I wish I had gone.</zin>\n<zin>If only I had known.</zin>') {
  chat = vi.spyOn(apiClient, 'chatRequest').mockImplementation(async (text, prompt) => (
    prompt.startsWith('Je maakt vertaaloefeningen')
      ? { response: sentences }
      : { response: `Oordeel: ${text.includes('fout') ? 'fout' : 'goed'}\nNatuurlijker: ${text}\nFeedback: Prima. (Fine.)` }
  ))
}

async function translate(result: { current: ReturnType<typeof useTopicQuiz> }, text: string) {
  act(() => result.current.setAnswer(text))
  act(() => result.current.check())
  await waitFor(() => expect(result.current.evaluation).not.toBe(''))
  act(() => result.current.next())
}

describe('useTopicQuiz', () => {
  afterEach(() => vi.restoreAllMocks())

  it('asks Claude for sentences about the note, then grades each translation once', async () => {
    fakeClaude()
    const { result } = renderHook(() => useTopicQuiz())

    act(() => result.current.start(note))
    await waitFor(() => expect(result.current.current).toBe('I wish I had gone.'))
    expect(chat.mock.calls[0][1]).toContain('Wensen en spijt')
    expect(chat.mock.calls[0][1]).toContain('Ik wou dat ik het had geweten')
    expect(result.current.total).toBe(2)

    await translate(result, 'Ik wou dat ik was gegaan.')
    expect(result.current.current).toBe('If only I had known.')
    await translate(result, 'fout')

    expect(result.current.finished).toBe(true)
    expect(result.current.score).toBe(1)
    expect(result.current.answered).toBe(2)
    expect(chat.mock.calls[1][1]).toContain('De Engelse zin was: "I wish I had gone."')
  })

  it('does not grade an empty translation', async () => {
    fakeClaude()
    const { result } = renderHook(() => useTopicQuiz())
    act(() => result.current.start(note))
    await waitFor(() => expect(result.current.current).not.toBeNull())

    act(() => result.current.check())

    expect(chat).toHaveBeenCalledTimes(1)
  })

  it('shows an error when Claude writes no sentences', async () => {
    fakeClaude('   ')
    const { result } = renderHook(() => useTopicQuiz())

    act(() => result.current.start(note))

    await waitFor(() => expect(result.current.error).toBe('Kon geen zinnen maken.'))
    expect(result.current.current).toBeNull()
  })

  it('skips a sentence without asking Claude, and does not count it', async () => {
    fakeClaude()
    const { result } = renderHook(() => useTopicQuiz())
    act(() => result.current.start(note))
    await waitFor(() => expect(result.current.current).toBe('I wish I had gone.'))

    act(() => result.current.skip())

    expect(result.current.current).toBe('If only I had known.')
    expect(result.current.skipped).toBe(1)
    expect(chat).toHaveBeenCalledTimes(1)
    await translate(result, 'Had ik het maar geweten.')
    expect(result.current.finished).toBe(true)
    expect(result.current.score).toBe(1)
    expect(result.current.answered).toBe(1)
  })
})
