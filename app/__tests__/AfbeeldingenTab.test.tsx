import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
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
    expect(screen.getByText('1 afbeeldingen · 1 met uitleg')).toBeTruthy()
    expect(screen.getByText('1 afbeeldingen · 0 met uitleg')).toBeTruthy()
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

  it('says which .txt to add when a picture has no meaning', () => {
    renderTab({ texts: { p2: null } })

    fireEvent.change(screen.getByLabelText('Onderwerp'), { target: { value: 'Stad' } })
    fireEvent.click(screen.getByText('Start'))
    fireEvent.click(screen.getByText('Toon betekenis (Spatie)'))

    expect(screen.getByText('tram.txt')).toBeTruthy()
  })

  it('shows the error when the folder cannot be loaded', () => {
    renderTab({ topics: [], error: 'De afbeeldingenmap is niet ingesteld (database.googleVocabularyFolder).' })

    expect(screen.getByRole('alert').textContent).toContain('niet ingesteld')
  })
})
