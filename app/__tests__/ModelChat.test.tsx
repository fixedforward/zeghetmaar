import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { ModelChat } from '../components/ModelChat'

const fetchMock = vi.fn()

function jsonResponse(body: unknown, status = 200) {
  return Promise.resolve({ ok: status < 400, status, json: () => Promise.resolve(body) } as Response)
}

beforeEach(() => {
  fetchMock.mockReset()
  global.fetch = fetchMock
})

describe('ModelChat', () => {
  it('shows the server and the model it talks to', async () => {
    fetchMock.mockReturnValueOnce(jsonResponse({ configured: true, baseUrl: 'http://gpu-box.tail1234.ts.net:11434/v1', model: 'qwen3:8b' }))

    render(<ModelChat />)

    expect(await screen.findByText('http://gpu-box.tail1234.ts.net:11434/v1')).toBeTruthy()
    expect(screen.getByText('qwen3:8b')).toBeTruthy()
  })

  it('explains how to set it up and blocks typing when no model is configured', async () => {
    fetchMock.mockReturnValueOnce(jsonResponse({ configured: false }))

    render(<ModelChat />)

    expect(await screen.findByText(/Je eigen model is niet ingesteld/)).toBeTruthy()
    expect((screen.getByLabelText('Bericht') as HTMLTextAreaElement).disabled).toBe(true)
  })

  it('sends on Enter, shows the answer with its time, and keeps Shift+Enter for a new line', async () => {
    fetchMock
      .mockReturnValueOnce(jsonResponse({ configured: true, baseUrl: 'http://gpu-box:11434/v1', model: 'qwen3:8b' }))
      .mockReturnValueOnce(jsonResponse({ text: 'Hallo!', ms: 1234, model: 'qwen3:8b' }))
    render(<ModelChat />)
    const field = screen.getByLabelText('Bericht') as HTMLTextAreaElement
    await screen.findByText('qwen3:8b')

    fireEvent.change(field, { target: { value: 'Hoi' } })
    fireEvent.keyDown(field, { key: 'Enter', shiftKey: true })
    expect(fetchMock).toHaveBeenCalledTimes(1)

    fireEvent.keyDown(field, { key: 'Enter' })

    expect(await screen.findByText('Hallo!')).toBeTruthy()
    expect(screen.getByText('1.2 s')).toBeTruthy()
    expect(field.value).toBe('')
  })

  it('shows why the model did not answer', async () => {
    fetchMock
      .mockReturnValueOnce(jsonResponse({ configured: true, baseUrl: 'http://gpu-box:11434/v1', model: 'qwen3:8b' }))
      .mockReturnValueOnce(jsonResponse({ error: 'Geen antwoord van je model: HTTP 404 from …', ms: 20 }, 502))
    vi.spyOn(console, 'error').mockImplementation(() => {})
    render(<ModelChat />)
    await screen.findByText('qwen3:8b')

    fireEvent.change(screen.getByLabelText('Bericht'), { target: { value: 'Hoi' } })
    fireEvent.click(screen.getByText('Verzenden'))

    await waitFor(() => expect(screen.getByRole('alert').textContent).toBe('Geen antwoord van je model: HTTP 404 from …'))
  })
})
