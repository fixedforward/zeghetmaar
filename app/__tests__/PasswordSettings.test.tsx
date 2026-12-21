import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { PasswordSettings } from '../components/PasswordSettings'

const fetchMock = vi.fn()

function jsonResponse(body: unknown, status = 200) {
  return Promise.resolve({ ok: status < 400, status, json: () => Promise.resolve(body) } as Response)
}

beforeEach(() => {
  fetchMock.mockReset()
  global.fetch = fetchMock
})

describe('PasswordSettings', () => {
  it('without a password shows only "Nieuw wachtwoord" under "Wachtwoord instellen"', () => {
    render(<PasswordSettings hasPassword={false} />)

    expect(screen.getByText('Wachtwoord instellen')).toBeTruthy()
    expect(screen.getByLabelText('Nieuw wachtwoord')).toBeTruthy()
    expect(screen.queryByLabelText('Huidig wachtwoord')).toBeNull()
  })

  it('with a password also shows "Huidig wachtwoord" under "Wachtwoord wijzigen"', () => {
    render(<PasswordSettings hasPassword />)

    expect(screen.getByText('Wachtwoord wijzigen')).toBeTruthy()
    expect(screen.getByLabelText('Huidig wachtwoord')).toBeTruthy()
    expect(screen.getByLabelText('Nieuw wachtwoord')).toBeTruthy()
  })

  it('saves a first password with PUT, confirms it and clears the field', async () => {
    fetchMock.mockReturnValueOnce(jsonResponse({ ok: true }))
    render(<PasswordSettings hasPassword={false} />)

    fireEvent.change(screen.getByLabelText('Nieuw wachtwoord'), { target: { value: 'nieuw-wachtwoord' } })
    fireEvent.click(screen.getByRole('button', { name: 'Wachtwoord opslaan' }))

    expect(await screen.findByText('Wachtwoord opgeslagen.')).toBeTruthy()
    expect(fetchMock).toHaveBeenCalledWith('/api/me/password', expect.objectContaining({
      method: 'PUT',
      body: JSON.stringify({ newPassword: 'nieuw-wachtwoord' }),
    }))
    await waitFor(() => expect((screen.getByLabelText('Nieuw wachtwoord') as HTMLInputElement).value).toBe(''))
  })

  it('sends the current password too and clears both fields', async () => {
    fetchMock.mockReturnValueOnce(jsonResponse({ ok: true }))
    render(<PasswordSettings hasPassword />)

    fireEvent.change(screen.getByLabelText('Huidig wachtwoord'), { target: { value: 'oud-wachtwoord' } })
    fireEvent.change(screen.getByLabelText('Nieuw wachtwoord'), { target: { value: 'nieuw-wachtwoord' } })
    fireEvent.click(screen.getByRole('button', { name: 'Wachtwoord opslaan' }))

    expect(await screen.findByText('Wachtwoord opgeslagen.')).toBeTruthy()
    expect(fetchMock).toHaveBeenCalledWith('/api/me/password', expect.objectContaining({
      method: 'PUT',
      body: JSON.stringify({ currentPassword: 'oud-wachtwoord', newPassword: 'nieuw-wachtwoord' }),
    }))
    await waitFor(() => {
      expect((screen.getByLabelText('Huidig wachtwoord') as HTMLInputElement).value).toBe('')
      expect((screen.getByLabelText('Nieuw wachtwoord') as HTMLInputElement).value).toBe('')
    })
  })

  it('shows the error of a 400 and does not confirm', async () => {
    fetchMock.mockReturnValueOnce(jsonResponse({ error: 'Je huidige wachtwoord klopt niet.' }, 400))
    render(<PasswordSettings hasPassword />)

    fireEvent.change(screen.getByLabelText('Huidig wachtwoord'), { target: { value: 'fout-wachtwoord' } })
    fireEvent.change(screen.getByLabelText('Nieuw wachtwoord'), { target: { value: 'nieuw-wachtwoord' } })
    fireEvent.click(screen.getByRole('button', { name: 'Wachtwoord opslaan' }))

    expect(await screen.findByText('Je huidige wachtwoord klopt niet.')).toBeTruthy()
    expect(screen.queryByText('Wachtwoord opgeslagen.')).toBeNull()
  })
})
