import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react'
import type { ComponentProps } from 'react'
import { AfbeeldingenTab } from '../components/AfbeeldingenTab'
import type { VocabularyTopic } from '../types'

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
    loadTopics: vi.fn(),
    loadTexts: vi.fn(),
    deletePictureAsync: vi.fn().mockResolvedValue(null),
    isLoggedIn: true,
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

  it('starts on the chosen topic, loads its texts and shows the meaning on Space', () => {
    const props = renderTab({ texts: { p1: 'de pan – the pan' } })

    fireEvent.change(screen.getByLabelText('Onderwerp'), { target: { value: 'Keuken' } })
    fireEvent.click(screen.getByText('Start'))

    expect(props.loadTexts).toHaveBeenCalledWith([topics[0].pictures[0]])
    expect(screen.getByRole('img', { name: 'Afbeelding bij Keuken' }).getAttribute('src')).toBe('/api/vocabulary/image/p1')

    fireEvent.keyDown(window, { key: ' ' })
    expect(screen.getByText('de pan – the pan')).toBeTruthy()

    fireEvent.keyDown(window, { key: ' ' })
    expect(props.tracker.onCheckIn).toHaveBeenCalled()
    expect(screen.getByText('1 afbeelding beschreven')).toBeTruthy()
  })

  it('starts that topic when you click its row, and Nog een ronde repeats it', () => {
    const props = renderTab()

    fireEvent.click(screen.getByTitle('Oefen Stad'))

    expect(props.loadTexts).toHaveBeenCalledWith([topics[1].pictures[0]])
    expect(screen.getByRole('img', { name: 'Afbeelding bij Stad' })).toBeTruthy()

    fireEvent.keyDown(window, { key: ' ' })
    fireEvent.keyDown(window, { key: ' ' })
    fireEvent.click(screen.getByText('Nog een ronde'))

    expect(props.loadTexts).toHaveBeenLastCalledWith([topics[1].pictures[0]])
  })

  it('deletes the picture after Ja and leaves the round when it was the only one', async () => {
    const props = renderTab()
    fireEvent.click(screen.getByTitle('Oefen Keuken'))

    fireEvent.click(screen.getByText('✕ Verwijderen'))
    fireEvent.click(screen.getByText('Ja'))

    expect(props.deletePictureAsync).toHaveBeenCalledWith(topics[0].pictures[0])
    await waitFor(() => expect(screen.getByText('Start')).toBeTruthy())
    expect(props.tracker.onCheckIn).not.toHaveBeenCalled()
  })

  it('keeps the picture and shows the error when deleting fails', async () => {
    renderTab({ deletePictureAsync: vi.fn().mockResolvedValue('Kon de afbeelding niet naar de Afvalbak verplaatsen.') })
    fireEvent.click(screen.getByTitle('Oefen Keuken'))

    fireEvent.click(screen.getByText('✕ Verwijderen'))
    fireEvent.click(screen.getByText('Ja'))

    expect((await screen.findByRole('alert')).textContent).toBe('Kon de afbeelding niet naar de Afvalbak verplaatsen.')
    expect(screen.getByRole('img', { name: 'Afbeelding bij Keuken' })).toBeTruthy()
  })

  it('says which .txt to add when a picture has no meaning', () => {
    renderTab({ texts: { p2: null } })

    fireEvent.change(screen.getByLabelText('Onderwerp'), { target: { value: 'Stad' } })
    fireEvent.click(screen.getByText('Start'))
    fireEvent.click(screen.getByText('Toon betekenis (Spatie)'))

    expect(screen.getByText('tram.txt')).toBeTruthy()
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
    const form = within(screen.getByText('+ Afbeelding toevoegen').closest('details')!)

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
