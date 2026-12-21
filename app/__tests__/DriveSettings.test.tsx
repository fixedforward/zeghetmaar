import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { DriveSettings } from '../components/DriveSettings'

const fetchMock = vi.fn()
const assignMock = vi.fn()
const originalLocation = window.location

function jsonResponse(body: unknown, status = 200) {
  return Promise.resolve({ ok: status < 400, status, json: () => Promise.resolve(body) } as Response)
}

beforeEach(() => {
  fetchMock.mockReset()
  assignMock.mockReset()
  global.fetch = fetchMock
  Object.defineProperty(window, 'location', { value: { ...originalLocation, assign: assignMock }, writable: true })
})

afterEach(() => {
  Object.defineProperty(window, 'location', { value: originalLocation, writable: true })
})

describe('DriveSettings', () => {
  it('says Niet gekoppeld and offers Drive koppelen when no Drive is connected', async () => {
    fetchMock.mockReturnValueOnce(jsonResponse({ email: null }))

    render(<DriveSettings />)

    expect(await screen.findByText('Niet gekoppeld')).toBeTruthy()
    expect(screen.getByText('Google Drive')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Drive koppelen' })).toBeTruthy()
    expect(fetchMock).toHaveBeenCalledWith('/api/drive/status')
  })

  it('shows the connected email and offers Opnieuw koppelen', async () => {
    fetchMock.mockReturnValueOnce(jsonResponse({ email: 'a@b.c' }))

    render(<DriveSettings />)

    expect(await screen.findByText('Gekoppeld: a@b.c')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Opnieuw koppelen' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Drive koppelen' })).toBeNull()
  })

  it('goes to the connect route when the button is clicked', async () => {
    fetchMock.mockReturnValueOnce(jsonResponse({ email: null }))
    render(<DriveSettings />)
    await screen.findByText('Niet gekoppeld')

    fireEvent.click(screen.getByRole('button', { name: 'Drive koppelen' }))

    expect(assignMock).toHaveBeenCalledWith('/api/drive/connect')
  })
})
