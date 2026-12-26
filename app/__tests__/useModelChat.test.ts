import { describe, it, expect, vi, beforeEach, type Mock } from 'vitest'
import { renderHook, act, waitFor } from '@testing-library/react'
import { useModelChat } from '../hooks/useModelChat'

const INFO = { configured: true, baseUrl: 'http://gpu-box.tail1234.ts.net:11434/v1', model: 'qwen3:8b' }

function json(body: unknown, ok = true): Response {
  return { ok, json: () => Promise.resolve(body) } as Response
}

async function renderLoaded(...answers: (Response | Error)[]) {
  const fetchMock = vi.fn().mockResolvedValueOnce(json(INFO))
  for (const answer of answers) {
    if (answer instanceof Error) fetchMock.mockRejectedValueOnce(answer)
    else fetchMock.mockResolvedValueOnce(answer)
  }
  global.fetch = fetchMock
  const hook = renderHook(() => useModelChat())
  await waitFor(() => expect(hook.result.current.info).toEqual(INFO))
  return hook
}

describe('useModelChat', () => {
  beforeEach(() => {
    vi.resetAllMocks()
  })

  it('loads which server and model it talks to', async () => {
    await renderLoaded()

    expect(fetch).toHaveBeenCalledWith('/api/self-hosted-model')
  })

  it('shows why the info could not be loaded', async () => {
    global.fetch = vi.fn().mockResolvedValue(json({ error: 'Je hebt geen toegang.' }, false))
    const { result } = renderHook(() => useModelChat())

    await waitFor(() => expect(result.current.error).toBe('Je hebt geen toegang.'))
    expect(result.current.info).toBeNull()
  })

  it('sends the conversation so far and adds each answer with its time and thinking', async () => {
    const { result } = await renderLoaded(
      json({ text: 'Hallo!', reasoning: 'Groet.', ms: 812, model: 'qwen3:8b' }),
      json({ text: 'Goed!', ms: 400, model: 'qwen3:8b' }),
    )

    await act(async () => { await result.current.sendAsync('  Hoi ') })
    await act(async () => { await result.current.sendAsync('Hoe gaat het?') })

    expect(result.current.messages).toEqual([
      { role: 'user', content: 'Hoi' },
      { role: 'assistant', content: 'Hallo!', reasoning: 'Groet.', ms: 812 },
      { role: 'user', content: 'Hoe gaat het?' },
      { role: 'assistant', content: 'Goed!', ms: 400 },
    ])
    const [url, init] = (fetch as Mock).mock.calls[2]
    expect(url).toBe('/api/self-hosted-model')
    expect(init.method).toBe('POST')
    expect(JSON.parse(init.body)).toEqual({
      messages: [{ role: 'user', content: 'Hoi' }, { role: 'assistant', content: 'Hallo!' }, { role: 'user', content: 'Hoe gaat het?' }],
    })
    expect(result.current.sending).toBe(false)
  })

  it('keeps my message and shows the error when the model does not answer', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const { result } = await renderLoaded(json({ error: 'Geen antwoord van je model: Could not reach …', ms: 30 }, false))

    await act(async () => { await result.current.sendAsync('Hoi') })

    expect(result.current.messages).toEqual([{ role: 'user', content: 'Hoi' }])
    expect(result.current.error).toBe('Geen antwoord van je model: Could not reach …')
  })

  it('shows an error when the app server cannot be reached, and clears it on the next message', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const { result } = await renderLoaded(new TypeError('Failed to fetch'), json({ text: 'Hallo!', ms: 100, model: 'qwen3:8b' }))

    await act(async () => { await result.current.sendAsync('Hoi') })
    expect(result.current.error).toBe('Geen verbinding met de app.')

    await act(async () => { await result.current.sendAsync('Hoi?') })
    expect(result.current.error).toBe('')
  })

  it('does not send an empty message', async () => {
    const { result } = await renderLoaded()

    await act(async () => { await result.current.sendAsync('   ') })

    expect(fetch).toHaveBeenCalledTimes(1)
    expect(result.current.messages).toEqual([])
  })

  it('clear empties the conversation and the error', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const { result } = await renderLoaded(json({ error: 'kapot' }, false))
    await act(async () => { await result.current.sendAsync('Hoi') })

    act(() => { result.current.clear() })

    expect(result.current.messages).toEqual([])
    expect(result.current.error).toBe('')
  })
})
