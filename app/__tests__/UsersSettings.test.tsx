import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { UsersSettings } from '../components/UsersSettings'

const fetchMock = vi.fn()

function jsonResponse(body: unknown, status = 200) {
  return Promise.resolve({ ok: status < 400, status, json: () => Promise.resolve(body) } as Response)
}

const ADMIN = { id: 'u1', email: 'admin@example.com', isAdmin: true, createdAt: '2024-01-01T00:00:00.000Z' }
const ANN = { id: 'u2', email: 'ann@example.com', isAdmin: false, createdAt: '2024-01-02T00:00:00.000Z' }
const BOB = { id: 'u3', email: 'bob@example.com', isAdmin: false, disabled: true, createdAt: '2024-01-03T00:00:00.000Z' }

beforeEach(() => {
  fetchMock.mockReset()
  global.fetch = fetchMock
})

describe('UsersSettings', () => {
  it('lists the users, marking the admin and a disabled user', async () => {
    fetchMock.mockReturnValueOnce(jsonResponse({ users: [ADMIN, ANN, BOB] }))

    render(<UsersSettings />)

    expect(await screen.findByText('ann@example.com')).toBeTruthy()
    expect(screen.getByText('Gebruikers')).toBeTruthy()
    expect(screen.getByText('(admin)')).toBeTruthy()
    expect(screen.getByText('uitgeschakeld')).toBeTruthy()
    expect(screen.getAllByRole('button', { name: 'Uitschakelen' })).toHaveLength(1)
    expect(screen.getAllByRole('button', { name: 'Inschakelen' })).toHaveLength(1)
  })

  it('adds an email with POST, shows the new list and empties the field', async () => {
    fetchMock
      .mockReturnValueOnce(jsonResponse({ users: [ADMIN] }))
      .mockReturnValueOnce(jsonResponse({ users: [ADMIN, ANN] }, 201))
    render(<UsersSettings />)
    await screen.findByText('admin@example.com')

    fireEvent.change(screen.getByLabelText('E-mailadres'), { target: { value: 'ann@example.com' } })
    fireEvent.click(screen.getByRole('button', { name: 'Toevoegen' }))

    expect(await screen.findByText('ann@example.com')).toBeTruthy()
    expect(fetchMock).toHaveBeenLastCalledWith('/api/users', expect.objectContaining({
      method: 'POST',
      body: JSON.stringify({ email: 'ann@example.com' }),
    }))
    await waitFor(() => expect((screen.getByLabelText('E-mailadres') as HTMLInputElement).value).toBe(''))
  })

  it('disables a user with PUT', async () => {
    fetchMock
      .mockReturnValueOnce(jsonResponse({ users: [ADMIN, ANN] }))
      .mockReturnValueOnce(jsonResponse({ users: [ADMIN, { ...ANN, disabled: true }] }))
    render(<UsersSettings />)
    await screen.findByText('ann@example.com')

    fireEvent.click(screen.getByRole('button', { name: 'Uitschakelen' }))

    expect(await screen.findByText('uitgeschakeld')).toBeTruthy()
    expect(fetchMock).toHaveBeenLastCalledWith('/api/users', expect.objectContaining({
      method: 'PUT',
      body: JSON.stringify({ id: 'u2', disabled: true }),
    }))
  })

  it('shows the error text of a 409', async () => {
    fetchMock
      .mockReturnValueOnce(jsonResponse({ users: [ADMIN, ANN] }))
      .mockReturnValueOnce(jsonResponse({ error: 'Dit e-mailadres heeft al toegang.' }, 409))
    render(<UsersSettings />)
    await screen.findByText('ann@example.com')

    fireEvent.change(screen.getByLabelText('E-mailadres'), { target: { value: 'ann@example.com' } })
    fireEvent.click(screen.getByRole('button', { name: 'Toevoegen' }))

    expect(await screen.findByText('Dit e-mailadres heeft al toegang.')).toBeTruthy()
  })
})
