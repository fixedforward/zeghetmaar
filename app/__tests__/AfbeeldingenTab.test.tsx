import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react'
import type { ComponentProps } from 'react'
import { AfbeeldingenTab } from '../components/AfbeeldingenTab'
import type { VocabularyTopic } from '../types'
import * as chatgpt from '../lib/chatgpt'

const topics: VocabularyTopic[] = [
  { name: 'Keuken', pictures: [{ id: 'p1', name: 'pan.jpg', topic: 'Keuken', textFileId: 't1' }] },
  { name: 'Stad', pictures: [{ id: 'p2', name: 'tram.jpg', topic: 'Stad', textFileId: null }] },
]

function renderTab(overrides: Partial<ComponentProps<typeof AfbeeldingenTab>> = {}) {
  const props: ComponentProps<typeof AfbeeldingenTab> = {
    topics,
    loading: false,
    error: null,
    texts: {},
    folderUrl: 'https://drive.google.com/drive/folders/root1',
    loadTopics: vi.fn(),
    loadTexts: vi.fn(),
    deletePictureAsync: vi.fn().mockResolvedValue(null),
    saveTextAsync: vi.fn().mockResolvedValue(null),
    isLoggedIn: true,
    isAdmin: true,
    tracker: { practicedDates: new Set(), onCheckIn: vi.fn(), onCancelCheckIn: vi.fn() },
    ...overrides,
  }
  render(<AfbeeldingenTab {...props} />)
  return props
}

describe('AfbeeldingenTab', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  it('asks to log in when logged out', () => {
    const props = renderTab({ isLoggedIn: false })

    expect(screen.getByText('Log in om met je afbeeldingen te oefenen.')).toBeTruthy()
    expect(props.loadTopics).not.toHaveBeenCalled()
  })

  it('loads the topics and lists them with how many have a meaning', () => {
    const props = renderTab()

    expect(props.loadTopics).toHaveBeenCalled()
    expect(screen.getByText('1 afbeelding · 1 met uitleg')).toBeTruthy()
    expect(screen.getByText('1 afbeelding · 0 met uitleg')).toBeTruthy()
  })

  it('starts on the chosen topic, loads its texts, shows the meaning on Space and marks it with 2', () => {
    const props = renderTab({ texts: { p1: 'de pan – the pan' } })

    fireEvent.change(screen.getByLabelText('Onderwerp'), { target: { value: 'Keuken' } })
    fireEvent.click(screen.getByText('Start'))

    expect(props.loadTexts).toHaveBeenCalledWith([topics[0].pictures[0]])
    expect(screen.getByRole('img', { name: 'Afbeelding bij Keuken' }).getAttribute('src')).toBe('/api/vocabulary/image/p1')

    fireEvent.keyDown(window, { key: ' ' })
    expect(screen.getByText('de pan – the pan')).toBeTruthy()

    fireEvent.keyDown(window, { key: '2' })
    expect(props.tracker.onCheckIn).toHaveBeenCalled()
    expect(screen.getByText('1 afbeelding beschreven')).toBeTruthy()
    expect(screen.getByText('1 van 1 in één keer goed')).toBeTruthy()
  })

  it('brings a picture marked Fout back, and only the first answer counts', () => {
    renderTab()
    fireEvent.click(screen.getByTitle('Oefen Keuken'))

    fireEvent.keyDown(window, { key: ' ' })
    fireEvent.click(screen.getByText('✗ Fout (1)'))
    expect(screen.getByRole('img', { name: 'Afbeelding bij Keuken' })).toBeTruthy()

    fireEvent.keyDown(window, { key: ' ' })
    fireEvent.click(screen.getByText('✓ Goed (2)'))
    expect(screen.getByText('1 afbeelding beschreven')).toBeTruthy()
    expect(screen.getByText('0 van 1 in één keer goed')).toBeTruthy()
  })

  it('has an answer field to type or speak into, without a send button', () => {
    renderTab()
    fireEvent.click(screen.getByTitle('Oefen Keuken'))

    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'een pan op het fornuis' } })

    expect((screen.getByRole('textbox') as HTMLTextAreaElement).value).toBe('een pan op het fornuis')
    expect(screen.queryByText(/Verzenden/)).toBeNull()
  })

  it('starts that topic when you click its row, and Nog een ronde repeats it', () => {
    const props = renderTab()

    fireEvent.click(screen.getByTitle('Oefen Stad'))

    expect(props.loadTexts).toHaveBeenCalledWith([topics[1].pictures[0]])
    expect(screen.getByRole('img', { name: 'Afbeelding bij Stad' })).toBeTruthy()

    fireEvent.keyDown(window, { key: ' ' })
    fireEvent.keyDown(window, { key: '2' })
    fireEvent.click(screen.getByText('Nog een ronde'))

    expect(props.loadTexts).toHaveBeenLastCalledWith([topics[1].pictures[0]])
  })

  it('asks in a modal, deletes the picture and leaves the round when it was the only one', async () => {
    const props = renderTab()
    fireEvent.click(screen.getByTitle('Oefen Keuken'))

    fireEvent.click(screen.getByText('✕ Verwijderen'))
    fireEvent.click(within(screen.getByRole('alertdialog')).getByText('Verwijderen'))

    expect(props.deletePictureAsync).toHaveBeenCalledWith(topics[0].pictures[0])
    await waitFor(() => expect(screen.getByText('Start')).toBeTruthy())
    expect(props.tracker.onCheckIn).not.toHaveBeenCalled()
  })

  it('closes the modal without deleting on Annuleren, and ignores practice keys while it is open', () => {
    const props = renderTab()
    fireEvent.click(screen.getByTitle('Oefen Keuken'))

    fireEvent.click(screen.getByText('✕ Verwijderen'))
    expect(screen.getByRole('alertdialog', { name: 'Afbeelding verwijderen' }).textContent).toContain('"pan"')
    fireEvent.keyDown(window, { key: ' ' })
    expect(screen.queryByText('Toon betekenis (Spatie)')).toBeTruthy()

    fireEvent.click(screen.getByText('Annuleren'))
    expect(screen.queryByRole('alertdialog')).toBeNull()
    expect(props.deletePictureAsync).not.toHaveBeenCalled()
  })

  it('keeps the picture and shows the error when deleting fails', async () => {
    renderTab({ deletePictureAsync: vi.fn().mockResolvedValue('Kon de afbeelding niet naar de Afvalbak verplaatsen.') })
    fireEvent.click(screen.getByTitle('Oefen Keuken'))

    fireEvent.click(screen.getByText('✕ Verwijderen'))
    fireEvent.click(within(screen.getByRole('alertdialog')).getByText('Verwijderen'))

    expect((await screen.findByRole('alert')).textContent).toBe('Kon de afbeelding niet naar de Afvalbak verplaatsen.')
    expect(screen.getByRole('img', { name: 'Afbeelding bij Keuken' })).toBeTruthy()
  })

  it('lets me write a meaning for a picture without one, and saves it', async () => {
    const props = renderTab({ texts: { p2: null } })

    fireEvent.change(screen.getByLabelText('Onderwerp'), { target: { value: 'Stad' } })
    fireEvent.click(screen.getByText('Start'))
    fireEvent.click(screen.getByText('Toon betekenis (Spatie)'))

    expect(screen.getByText('Nog geen uitleg.')).toBeTruthy()
    fireEvent.click(screen.getByText('+ Uitleg schrijven'))
    fireEvent.change(screen.getByLabelText('Uitleg'), { target: { value: 'de tram – the tram' } })
    fireEvent.click(screen.getByText('Opslaan'))

    await waitFor(() => expect(props.saveTextAsync).toHaveBeenCalledWith(topics[1].pictures[0], 'de tram – the tram'))
    await waitFor(() => expect(screen.queryByText('Opslaan')).toBeNull())
  })

  it('keeps the edit open and shows the error when saving the meaning fails', async () => {
    renderTab({ texts: { p1: 'de pan' }, saveTextAsync: vi.fn().mockResolvedValue('Kon de uitleg niet opslaan in Drive.') })

    fireEvent.change(screen.getByLabelText('Onderwerp'), { target: { value: 'Keuken' } })
    fireEvent.click(screen.getByText('Start'))
    fireEvent.click(screen.getByText('Toon betekenis (Spatie)'))
    fireEvent.click(screen.getByText('Uitleg bewerken'))
    fireEvent.change(screen.getByDisplayValue('de pan'), { target: { value: 'de koekenpan' } })
    fireEvent.click(screen.getByText('Opslaan'))

    expect((await screen.findByRole('alert')).textContent).toBe('Kon de uitleg niet opslaan in Drive.')
    expect(screen.getByDisplayValue('de koekenpan')).toBeTruthy()
  })

  it('opens ChatGPT with the folder link and the order to follow the instructions file in it', async () => {
    const open = vi.spyOn(chatgpt, 'openChatGptWithPromptAsync').mockResolvedValue('clipboard')
    renderTab()

    fireEvent.click(screen.getByText('Toevoegen via ChatGPT ↗'))

    const prompt = open.mock.calls[0][0]
    expect(prompt).toContain('https://drive.google.com/drive/folders/root1')
    expect(prompt).toContain('lees dat bestand en volg die instructies precies')
    expect(await screen.findByText(/staat op je klembord/)).toBeTruthy()
    open.mockRestore()
  })

  it('hides the ChatGPT button for a user who is not an admin', () => {
    renderTab({ isAdmin: false })

    expect(screen.queryByText('Toevoegen via ChatGPT ↗')).toBeNull()
    expect(screen.getByText('+ Afbeelding toevoegen')).toBeTruthy()
  })

  it('disables the ChatGPT button until the folder link is loaded', () => {
    renderTab({ folderUrl: null })

    expect((screen.getByText('Toevoegen via ChatGPT ↗') as HTMLButtonElement).disabled).toBe(true)
  })

  it('uploads a picture with the AI draft made on request and reloads the topics', async () => {
    URL.createObjectURL = vi.fn(() => 'blob:preview')
    URL.revokeObjectURL = vi.fn()
    global.createImageBitmap = vi.fn().mockResolvedValue({ width: 10, height: 10, close: vi.fn() })
    HTMLCanvasElement.prototype.getContext = vi.fn(() => ({ fillRect: vi.fn(), drawImage: vi.fn() })) as never
    HTMLCanvasElement.prototype.toBlob = function (callback: BlobCallback) { callback(new Blob(['jpg'], { type: 'image/jpeg' })) }
    global.fetch = vi.fn()
      .mockResolvedValueOnce({ ok: true, json: () => Promise.resolve({ name: 'kom', text: 'de kom – the bowl' }) } as Response)
      .mockResolvedValueOnce({ ok: true, json: () => Promise.resolve({ ok: true }) } as Response)
    const props = renderTab()
    expect(screen.queryByLabelText('Afbeelding')).toBeNull()
    fireEvent.click(screen.getByText('+ Afbeelding toevoegen'))
    const form = within(screen.getByRole('region', { name: 'Afbeelding toevoegen' }))
    expect(form.getByText('Kies een afbeelding')).toBeTruthy()

    fireEvent.change(form.getByLabelText('Afbeelding'), { target: { files: [new File(['x'], 'IMG_1.png', { type: 'image/png' })] } })
    expect(await form.findByDisplayValue('img_1')).toBeTruthy()
    expect(fetch).not.toHaveBeenCalled()

    fireEvent.click(form.getByText('Uitleg maken met AI'))
    expect(await form.findByDisplayValue('kom')).toBeTruthy()
    expect(form.getByLabelText('Betekenis')).toHaveProperty('value', 'de kom – the bowl')
    expect(form.getByText('Opnieuw maken met AI')).toBeTruthy()
    expect(form.getByText('Wordt kom.jpg en kom.txt')).toBeTruthy()

    fireEvent.change(form.getByLabelText('Onderwerp'), { target: { value: 'Keuken' } })
    fireEvent.click(form.getByText('Opslaan in Drive'))

    await waitFor(() => expect(props.loadTopics).toHaveBeenCalledWith(true))
    expect(vi.mocked(fetch).mock.calls[1][0]).toBe('/api/vocabulary')
  })

  it('shows the error when the folder cannot be loaded', () => {
    renderTab({ topics: [], error: 'De afbeeldingenmap is niet ingesteld (database.googleVocabularyFolder).' })

    expect(screen.getByRole('alert').textContent).toContain('niet ingesteld')
  })
})
