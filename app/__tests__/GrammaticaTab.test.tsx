import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, fireEvent, within, waitFor } from '@testing-library/react'
import { GrammaticaTab } from '../components/GrammaticaTab'
import * as apiClient from '../lib/apiClient'
import * as chatgpt from '../lib/chatgpt'

const notes = [
  { id: 'n1', title: 'Hypothetische situaties', text: 'I wish I had known -> Ik wou dat ik het had geweten', createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z' },
  { id: 'n2', title: '', text: 'Om te + infinitief\nIk ga naar huis om te slapen', createdAt: '2026-01-02T00:00:00.000Z', updatedAt: '2026-01-02T00:00:00.000Z' },
]

function renderTab(isLoggedIn = true) {
  const props = { notes, loading: false, error: null, loadNotes: vi.fn() }
  render(<GrammaticaTab {...props} isLoggedIn={isLoggedIn} />)
  return props
}

const openChoices = (name: string) => {
  const row = screen.getByText(name).closest('li')!
  fireEvent.click(within(row).getByText('Oefenen'))
  return within(screen.getByRole('dialog'))
}

describe('GrammaticaTab', () => {
  afterEach(() => vi.restoreAllMocks())

  it('asks to log in when logged out', () => {
    const props = renderTab(false)

    expect(screen.getByText('Log in om met je notities te oefenen.')).toBeTruthy()
    expect(props.loadNotes).not.toHaveBeenCalled()
  })

  it('lists every note as a topic, by title or first line', () => {
    const props = renderTab()

    expect(props.loadNotes).toHaveBeenCalled()
    expect(screen.getByText('Hypothetische situaties')).toBeTruthy()
    expect(screen.getByText('Om te + infinitief')).toBeTruthy()
  })

  it('Oefenen offers a paid and a free way', () => {
    renderTab()

    const modal = openChoices('Hypothetische situaties')

    expect(modal.getByText('Oefenen: Hypothetische situaties')).toBeTruthy()
    expect(modal.getByText('Vertalen in de app')).toBeTruthy()
    expect(modal.getByText('betaald')).toBeTruthy()
    expect(modal.getByText('Vertalen met ChatGPT ↗')).toBeTruthy()
    expect(modal.getByText('gratis')).toBeTruthy()
  })

  it('the free way opens ChatGPT with the topic and my notes', async () => {
    const open = vi.spyOn(chatgpt, 'openChatGptWithPromptAsync').mockResolvedValue('url')
    renderTab()

    fireEvent.click(openChoices('Hypothetische situaties').getByText('Vertalen met ChatGPT ↗'))

    await waitFor(() => expect(open).toHaveBeenCalled())
    expect(open.mock.calls[0][0]).toContain('Onderwerp: Hypothetische situaties')
    expect(open.mock.calls[0][0]).toContain('Ik wou dat ik het had geweten')
    expect(open.mock.calls[0][0]).toContain('10 korte')
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('the paid way starts the translation quiz in the app', async () => {
    vi.spyOn(apiClient, 'chatRequest').mockResolvedValue({ response: '<zin>I wish I had known.</zin>' })
    renderTab()

    fireEvent.click(openChoices('Hypothetische situaties').getByText('Vertalen in de app'))

    expect(await screen.findByText('I wish I had known.')).toBeTruthy()
    expect(screen.getByText('Vertaal naar het Nederlands')).toBeTruthy()
  })
})
