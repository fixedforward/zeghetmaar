import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent, within } from '@testing-library/react'
import type { ComponentProps } from 'react'
import { VandaagTab } from '../components/VandaagTab'

function renderVandaag(overrides: Partial<ComponentProps<typeof VandaagTab>> = {}) {
  const props: ComponentProps<typeof VandaagTab> = {
    isLoggedIn: true,
    today: '2026-11-10',
    goals: [{ tab: 'taaleilanden', done: false }],
    streak: 12,
    practicedDays: new Set(['2026-11-09', '2026-11-10']),
    recentWords: [],
    onSelect: vi.fn(),
    chatGptGoals: [
      { type: 'schrijven', label: 'Schrijfoefening in ChatGPT', done: false },
      { type: 'actiebeschrijving', label: 'Actiebeschrijvingsoefening in ChatGPT', done: true },
    ],
    onCheckInChatGpt: vi.fn(),
    onCancelChatGpt: vi.fn(),
    onSignIn: vi.fn(),
    ...overrides,
  }
  render(<VandaagTab {...props} />)
  return props
}

describe('VandaagTab', () => {
  it('says how many of the three goals are done and offers Taaleilanden next', () => {
    const props = renderVandaag()
    expect(screen.getByText('Je hebt 1 van de 3 dagdoelen gehaald.')).toBeTruthy()
    fireEvent.click(screen.getByText('▶ Volgende: Taaleilanden'))
    expect(props.onSelect).toHaveBeenCalledWith('taaleilanden')
  })

  it('shows Taaleilanden as done or not done', () => {
    renderVandaag({ goals: [{ tab: 'taaleilanden', done: true }] })
    const card = screen.getByText('Taaleilanden').closest('article') as HTMLElement
    expect(within(card).getByText('Gedaan')).toBeTruthy()
    expect(within(card).getByText('Nog een ronde')).toBeTruthy()
  })

  it('has no other goal cards: no word goal and no listening check-in', () => {
    renderVandaag()
    expect(screen.queryByText('Woorden verzamelen')).toBeNull()
    expect(screen.queryByText('Ik heb vandaag geluisterd')).toBeNull()
  })

  it('checks in a ChatGPT exercise by hand, and cancels one that is done', () => {
    const props = renderVandaag()
    const writing = screen.getByText('Schrijfoefening in ChatGPT').closest('article') as HTMLElement
    const description = screen.getByText('Actiebeschrijvingsoefening in ChatGPT').closest('article') as HTMLElement

    fireEvent.click(within(writing).getByText('Vandaag gedaan'))
    fireEvent.click(within(description).getByText('Annuleren'))

    expect(props.onCheckInChatGpt).toHaveBeenCalledWith('schrijven')
    expect(props.onCancelChatGpt).toHaveBeenCalledWith('actiebeschrijving')
  })

  it('shows the ChatGPT exercises among the daily goals', () => {
    renderVandaag()
    const dagdoelen = screen.getByRole('region', { name: 'Dagdoelen' })
    expect(within(dagdoelen).getByText('Schrijfoefening in ChatGPT')).toBeTruthy()
    expect(within(dagdoelen).getByText('Actiebeschrijvingsoefening in ChatGPT')).toBeTruthy()
  })

  it('has no Volgende button when only ChatGPT exercises are left', () => {
    renderVandaag({ goals: [{ tab: 'taaleilanden', done: true }] })
    expect(screen.getByText('Je hebt 2 van de 3 dagdoelen gehaald.')).toBeTruthy()
    expect(screen.queryByText(/Volgende/)).toBeNull()
  })

  it('shows the streak', () => {
    renderVandaag()
    expect(screen.getByText('12 dagen op rij')).toBeTruthy()
  })

  it('has no Volgende button once every goal is done', () => {
    renderVandaag({
      goals: [{ tab: 'taaleilanden', done: true }],
      chatGptGoals: [
        { type: 'schrijven', label: 'Schrijfoefening in ChatGPT', done: true },
        { type: 'actiebeschrijving', label: 'Actiebeschrijvingsoefening in ChatGPT', done: true },
      ],
    })
    expect(screen.getByText('Alle dagdoelen gehaald. Goed bezig!')).toBeTruthy()
    expect(screen.queryByText(/Volgende/)).toBeNull()
  })

  it('asks you to log in instead of showing goals when logged out', () => {
    const props = renderVandaag({ isLoggedIn: false })
    expect(screen.queryByText('Dagdoelen')).toBeNull()
    fireEvent.click(screen.getByText('Inloggen met Google'))
    expect(props.onSignIn).toHaveBeenCalledOnce()
  })
})
