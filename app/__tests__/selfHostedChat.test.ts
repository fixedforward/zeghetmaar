// @vitest-environment node
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { SELF_HOSTED_TIMEOUT_MS, selfHostedChatAsync, toSelfHostedContent } from '../lib/selfHostedChat'

const QWEN = { baseUrl: 'http://gpu-box.tail1234.ts.net:11434/v1', model: 'qwen3:8b' }
const ENDPOINT = 'http://gpu-box.tail1234.ts.net:11434/v1/chat/completions'
const HOI = [{ role: 'user' as const, content: 'Hoi' }]
const fetchMock = vi.fn()

function reply(message: Record<string, unknown>): Response {
  return Response.json({ choices: [{ message: { role: 'assistant', ...message } }] })
}

beforeEach(() => {
  fetchMock.mockReset()
  fetchMock.mockResolvedValue(reply({ content: 'Hallo!' }))
  vi.stubGlobal('fetch', fetchMock)
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('selfHostedChatAsync', () => {
  it('posts the messages to <baseUrl>/chat/completions of the OpenAI-compatible server', async () => {
    const result = await selfHostedChatAsync(QWEN, HOI)

    expect(result).toEqual({ text: 'Hallo!' })
    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toBe(ENDPOINT)
    expect(init.method).toBe('POST')
    expect(init.headers).toEqual({ 'Content-Type': 'application/json' })
    expect(JSON.parse(init.body)).toEqual({ model: 'qwen3:8b', messages: HOI, stream: false })
    expect(init.signal).toBeInstanceOf(AbortSignal)
  })

  it('drops a trailing slash from the base url and sends the api key as a bearer token', async () => {
    await selfHostedChatAsync({ ...QWEN, baseUrl: `${QWEN.baseUrl}/`, apiKey: 'secret' }, HOI)

    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toBe(ENDPOINT)
    expect(init.headers).toEqual({ 'Content-Type': 'application/json', Authorization: 'Bearer secret' })
  })

  it("splits Qwen's <think> block off the answer", async () => {
    fetchMock.mockResolvedValue(reply({ content: '<think>\nDe gebruiker groet.\n</think>\n\nHallo!' }))

    expect(await selfHostedChatAsync(QWEN, HOI)).toEqual({ text: 'Hallo!', reasoning: 'De gebruiker groet.' })
  })

  it('reads the reasoning that Ollama and vLLM send in a field of its own', async () => {
    fetchMock
      .mockResolvedValueOnce(reply({ content: 'Hallo!', reasoning: 'Groet terug.' }))
      .mockResolvedValueOnce(reply({ content: 'Hallo!', reasoning_content: 'Groet terug.' }))

    expect(await selfHostedChatAsync(QWEN, HOI)).toEqual({ text: 'Hallo!', reasoning: 'Groet terug.' })
    expect(await selfHostedChatAsync(QWEN, HOI)).toEqual({ text: 'Hallo!', reasoning: 'Groet terug.' })
  })

  it('throws with the status and the start of the body when the server answers an error', async () => {
    fetchMock.mockResolvedValue(new Response('model "qwen3:8b" not found', { status: 404 }))

    await expect(selfHostedChatAsync(QWEN, HOI)).rejects.toThrow(`HTTP 404 from ${ENDPOINT}: model "qwen3:8b" not found`)
  })

  it('throws with the network error when the server cannot be reached', async () => {
    const cause = Object.assign(new Error('connect ECONNREFUSED 100.64.0.7:11434'), { code: 'ECONNREFUSED' })
    fetchMock.mockRejectedValue(new TypeError('fetch failed', { cause }))

    await expect(selfHostedChatAsync(QWEN, HOI)).rejects.toThrow(`Could not reach ${ENDPOINT}: connect ECONNREFUSED 100.64.0.7:11434`)
  })

  it('says when the server took too long', async () => {
    fetchMock.mockRejectedValue(new DOMException('The operation was aborted due to timeout', 'TimeoutError'))

    await expect(selfHostedChatAsync(QWEN, HOI)).rejects.toThrow(`No answer from ${ENDPOINT} within ${SELF_HOSTED_TIMEOUT_MS / 1000} s`)
  })

  it('throws when the answer has no text besides its thinking', async () => {
    fetchMock.mockResolvedValue(reply({ content: '<think>Hmm</think>' }))

    await expect(selfHostedChatAsync(QWEN, HOI)).rejects.toThrow('Model qwen3:8b returned no text.')
  })
})

describe('toSelfHostedContent', () => {
  it('keeps a plain text', () => {
    expect(toSelfHostedContent('Hoi')).toBe('Hoi')
  })

  it('turns an image block into an image_url with a data url', () => {
    expect(toSelfHostedContent([
      { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: 'anBn' } },
      { type: 'text', text: 'Beschrijf' },
    ])).toEqual([
      { type: 'image_url', image_url: { url: 'data:image/jpeg;base64,anBn' } },
      { type: 'text', text: 'Beschrijf' },
    ])
  })
})
