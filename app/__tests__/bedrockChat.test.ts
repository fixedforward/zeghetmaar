// @vitest-environment node
import { describe, it, expect, vi } from 'vitest'
import { bedrockChatAsync, type BedrockClient } from '../lib/bedrockChat'

function fakeClient(message: Record<string, unknown>) {
  const create = vi.fn().mockResolvedValue(message)
  return { client: { messages: { create } } as unknown as BedrockClient, create }
}

describe('bedrockChatAsync', () => {
  it('sends the prompt as system and the text as the user message', async () => {
    const { client, create } = fakeClient({ stop_reason: 'end_turn', content: [{ type: 'text', text: 'Hallo' }] })

    const response = await bedrockChatAsync(client, 'eu.anthropic.claude-haiku-5-5', 'Leg uit', 'gezellig')

    expect(response).toBe('Hallo')
    expect(create).toHaveBeenCalledWith(expect.objectContaining({
      model: 'eu.anthropic.claude-haiku-5-5',
      system: 'Leg uit',
      messages: [{ role: 'user', content: 'gezellig' }],
    }))
  })

  it('sends an image with its text as blocks of the user message', async () => {
    const { client, create } = fakeClient({ stop_reason: 'end_turn', content: [{ type: 'text', text: 'de zon' }] })
    const content = [
      { type: 'image' as const, source: { type: 'base64' as const, media_type: 'image/jpeg' as const, data: 'abc' } },
      { type: 'text' as const, text: 'Beschrijf' },
    ]

    expect(await bedrockChatAsync(client, 'm', 's', content)).toBe('de zon')
    expect(create).toHaveBeenCalledWith(expect.objectContaining({ messages: [{ role: 'user', content }] }))
  })

  it('joins the text blocks and skips thinking blocks', async () => {
    const { client } = fakeClient({
      stop_reason: 'end_turn',
      content: [{ type: 'thinking', thinking: '' }, { type: 'text', text: 'Een ' }, { type: 'text', text: 'antwoord' }],
    })

    expect(await bedrockChatAsync(client, 'm', 's', 't')).toBe('Een antwoord')
  })

  it('throws on a refusal', async () => {
    const { client } = fakeClient({ stop_reason: 'refusal', stop_details: { category: 'cyber' }, content: [] })

    await expect(bedrockChatAsync(client, 'm', 's', 't')).rejects.toThrow(/refused.*cyber/)
  })

  it('throws when there is no text', async () => {
    const { client } = fakeClient({ stop_reason: 'end_turn', content: [] })

    await expect(bedrockChatAsync(client, 'm', 's', 't')).rejects.toThrow(/no text/)
  })
})
