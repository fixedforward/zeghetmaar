import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, fireEvent, within, waitFor } from '@testing-library/react'
import { GrammaticaTab } from '../components/GrammaticaTab'
import * as apiClient from '../lib/apiClient'
import * as chatgpt from '../lib/chatgpt'
import type { GrammarTopic } from '../types'

const topics: GrammarTopic[] = [
  { id: 'n1', title: 'Hypothetische situaties, wensen en spijt', text: 'I wish I had known -> Ik wou dat ik het had geweten', createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z' },
  { id: 'n2', title: '', text: 'Om te + infinitief\nIk ga naar huis om te slapen', createdAt: '2026-01-02T00:00:00.000Z', updatedAt: '2026-01-02T00:00:00.000Z' },
]

function renderTab(isLoggedIn = true) {
  const props = {
    topics, loading: false, saving: false, error: null, loadTopics: vi.fn(),
    addTopicAsync: vi.fn().mockResolvedValue(true), setTitleAsync: vi.fn().mockResolvedValue(true),
    setTextAsync: vi.fn().mockResolvedValue(true), deleteTopicAsync: vi.fn().mockResolvedValue(true),
  }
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

    expect(screen.getByText('Log in om grammatica te oefenen.')).toBeTruthy()
    expect(props.loadTopics).not.toHaveBeenCalled()
  })

  it('lists every topic, by title or first line', () => {
    const props = renderTab()

    expect(props.loadTopics).toHaveBeenCalled()
    expect(screen.getByText('Om te + infinitief')).toBeTruthy()
    expect(screen.getByText('Hypothetische situaties, wensen en spijt')).toBeTruthy()
  })

  it('Oefenen offers a paid and a free way', () => {
    renderTab()

    const modal = openChoices('Hypothetische situaties, wensen en spijt')

    expect(modal.getByText('Oefenen: Hypothetische situaties, wensen en spijt')).toBeTruthy()
    expect(modal.getByText('Vertalen in de app')).toBeTruthy()
    expect(modal.getByText('betaald')).toBeTruthy()
    expect(modal.getByText('Vertalen met ChatGPT ↗')).toBeTruthy()
    expect(modal.getByText('gratis')).toBeTruthy()
  })

  it('the free way opens ChatGPT with the topic and its explanation', async () => {
    const open = vi.spyOn(chatgpt, 'openChatGptWithPromptAsync').mockResolvedValue('url')
    renderTab()

    fireEvent.click(openChoices('Hypothetische situaties, wensen en spijt').getByText('Vertalen met ChatGPT ↗'))

    await waitFor(() => expect(open).toHaveBeenCalled())
    expect(open.mock.calls[0][0]).toContain('Onderwerp: Hypothetische situaties, wensen en spijt')
    expect(open.mock.calls[0][0]).toContain('Ik wou dat ik het had geweten')
    expect(open.mock.calls[0][0]).toContain('10 korte')
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('the paid way starts the translation quiz in the app', async () => {
    vi.spyOn(apiClient, 'chatRequest').mockResolvedValue({ response: '<zin>I wish I had known.</zin>' })
    renderTab()

    fireEvent.click(openChoices('Hypothetische situaties, wensen en spijt').getByText('Vertalen in de app'))

    expect(await screen.findByText('I wish I had known.')).toBeTruthy()
    expect(screen.getByText('Vertaal naar het Nederlands')).toBeTruthy()
  })

  it('splits a topic whose title lists several parts into one row per part, plus the whole', async () => {
    const open = vi.spyOn(chatgpt, 'openChatGptWithPromptAsync').mockResolvedValue('url')
    renderTab()

    expect(screen.getByText('Hypothetische situaties')).toBeTruthy()
    expect(screen.getByText('Wensen')).toBeTruthy()
    expect(screen.getByText('Spijt')).toBeTruthy()
    expect(screen.getByText('Alle delen door elkaar')).toBeTruthy()

    fireEvent.click(openChoices('Wensen').getByText('Vertalen met ChatGPT ↗'))

    await waitFor(() => expect(open).toHaveBeenCalled())
    expect(open.mock.calls[0][0]).toContain('Oefen alleen dit deel van het onderwerp: Wensen.')
  })

  it('the paid way on a part asks Claude for sentences about that part only', async () => {
    const chat = vi.spyOn(apiClient, 'chatRequest').mockResolvedValue({ response: '<zin>I wish I could go.</zin>' })
    renderTab()

    fireEvent.click(openChoices('Spijt').getByText('Vertalen in de app'))

    expect(await screen.findByText('I wish I could go.')).toBeTruthy()
    expect(chat.mock.calls[0][1]).toContain('Oefen alleen dit deel van het onderwerp: Spijt.')
  })

  it('adds a topic with its explanation and closes the form', async () => {
    const props = renderTab()

    fireEvent.click(screen.getByText('+ Onderwerp toevoegen'))
    const form = within(screen.getByRole('region', { name: 'Onderwerp toevoegen' }))
    fireEvent.change(form.getByLabelText('Onderwerp'), { target: { value: ' De en het ' } })
    fireEvent.change(form.getByLabelText('Uitleg'), { target: { value: 'het huis, de tafel' } })
    fireEvent.click(form.getByText('Opslaan'))

    await waitFor(() => expect(props.addTopicAsync).toHaveBeenCalledWith('De en het', 'het huis, de tafel'))
    await waitFor(() => expect(screen.queryByRole('region', { name: 'Onderwerp toevoegen' })).toBeNull())
  })

  it('does not save a topic without a title or an explanation', () => {
    const props = renderTab()

    fireEvent.click(screen.getByText('+ Onderwerp toevoegen'))
    const form = within(screen.getByRole('region', { name: 'Onderwerp toevoegen' }))
    fireEvent.change(form.getByLabelText('Onderwerp'), { target: { value: 'De en het' } })

    expect((form.getByText('Opslaan') as HTMLButtonElement).disabled).toBe(true)
    expect(props.addTopicAsync).not.toHaveBeenCalled()
  })

  it('edits and deletes a topic, but only on the whole-topic row', async () => {
    const props = renderTab()

    expect(within(screen.getByText('Wensen').closest('li')!).queryByText('Bewerken')).toBeNull()
    fireEvent.click(within(screen.getByText('Om te + infinitief').closest('li')!).getByText('Bewerken'))
    const row = within(screen.getByText('Om te + infinitief').closest('li')!)

    fireEvent.click(row.getAllByText('Bewerken')[1])
    fireEvent.change(row.getByLabelText('Uitleg'), { target: { value: 'Om te + infinitief: doel' } })
    fireEvent.click(row.getByText('Opslaan'))
    await waitFor(() => expect(props.setTextAsync).toHaveBeenCalledWith('n2', 'Om te + infinitief: doel'))

    fireEvent.click(row.getByText('✕ Verwijderen'))
    fireEvent.click(row.getByText('Ja'))
    expect(props.deleteTopicAsync).toHaveBeenCalledWith('n2')
  })
})
