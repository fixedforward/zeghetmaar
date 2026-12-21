import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { BedrockSettings } from '../components/BedrockSettings'

const fetchMock = vi.fn()

function jsonResponse(body: unknown, status = 200) {
  return Promise.resolve({ ok: status < 400, status, json: () => Promise.resolve(body) } as Response)
}

beforeEach(() => {
  fetchMock.mockReset()
  global.fetch = fetchMock
})

describe('BedrockSettings', () => {
  it('shows where the key comes from, its region and expiry', async () => {
    fetchMock.mockReturnValueOnce(jsonResponse({ source: 'config', region: 'eu-west-1', expiresAt: null, hasConfigKey: false }))

    render(<BedrockSettings />)

    expect(await screen.findByText('Gebruikte key: uit config.json · regio eu-west-1')).toBeTruthy()
  })

  it.each([
    [{ source: 'config', hasConfigKey: true }, 'Een key die je hier opslaat, gaat vóór config.json.'],
    [{ source: 'settings', hasConfigKey: true }, 'config.json heeft ook een key. Die wordt gebruikt als je deze verwijdert.'],
    [{ source: 'settings', hasConfigKey: false }, 'config.json heeft geen key. Na Verwijderen werkt de AI niet meer.'],
  ])('says which key is used after deleting the saved one (%o)', async (status, text) => {
    fetchMock.mockReturnValueOnce(jsonResponse({ ...status, region: 'eu-west-1', expiresAt: null }))

    render(<BedrockSettings />)

    expect(await screen.findByText(text)).toBeTruthy()
  })

  it('saves a new key with PUT and empties the fields afterwards', async () => {
    fetchMock
      .mockReturnValueOnce(jsonResponse({ source: null, region: null, expiresAt: null, hasConfigKey: false }))
      .mockReturnValueOnce(jsonResponse({ source: 'settings', region: 'eu-west-1', expiresAt: null, hasConfigKey: false }))
    render(<BedrockSettings />)
    await screen.findByText('Nog geen API-key ingesteld.')

    fireEvent.change(screen.getByLabelText('Bedrock API-key'), { target: { value: 'ABSKnew' } })
    fireEvent.change(screen.getByLabelText('Regio'), { target: { value: 'eu-west-1' } })
    fireEvent.click(screen.getByText('Opslaan'))

    expect(await screen.findByText('Gebruikte key: uit de database (hier opgeslagen) · regio eu-west-1')).toBeTruthy()
    expect(fetchMock).toHaveBeenLastCalledWith('/api/settings/bedrock', expect.objectContaining({
      method: 'PUT',
      body: JSON.stringify({ apiKey: 'ABSKnew', region: 'eu-west-1' }),
    }))
    expect((screen.getByLabelText('Bedrock API-key') as HTMLInputElement).value).toBe('')
  })

  it('shows the error when saving is refused and keeps what was typed', async () => {
    fetchMock
      .mockReturnValueOnce(jsonResponse({ source: null, region: null, expiresAt: null, hasConfigKey: false }))
      .mockReturnValueOnce(jsonResponse({ error: 'Deze key hoort bij regio eu-west-1, niet us-west-1.' }, 400))
    render(<BedrockSettings />)
    await screen.findByText('Nog geen API-key ingesteld.')

    fireEvent.change(screen.getByLabelText('Bedrock API-key'), { target: { value: 'bedrock-api-key-x' } })
    fireEvent.click(screen.getByText('Opslaan'))

    expect(await screen.findByText('✗ Deze key hoort bij regio eu-west-1, niet us-west-1.')).toBeTruthy()
    expect((screen.getByLabelText('Bedrock API-key') as HTMLInputElement).value).toBe('bedrock-api-key-x')
  })

  it('tests the connection through /api/health/bedrock', async () => {
    fetchMock
      .mockReturnValueOnce(jsonResponse({ source: 'settings', region: 'eu-west-1', expiresAt: null, hasConfigKey: false }))
      .mockReturnValueOnce(jsonResponse({ ok: true, ms: 812 }))
    render(<BedrockSettings />)
    await screen.findByText('Gebruikte key: uit de database (hier opgeslagen) · regio eu-west-1')

    fireEvent.click(screen.getByText('Test Bedrock-verbinding'))

    expect(await screen.findByText('✓ Verbonden in 812 ms')).toBeTruthy()
    await waitFor(() => expect(fetchMock).toHaveBeenLastCalledWith('/api/health/bedrock'))
  })

  it('removes the saved key with DELETE', async () => {
    fetchMock
      .mockReturnValueOnce(jsonResponse({ source: 'settings', region: 'eu-west-1', expiresAt: null, hasConfigKey: false }))
      .mockReturnValueOnce(jsonResponse({ source: null, region: null, expiresAt: null, hasConfigKey: false }))
    render(<BedrockSettings />)
    await screen.findByText('Gebruikte key: uit de database (hier opgeslagen) · regio eu-west-1')

    fireEvent.click(screen.getByText('Verwijderen uit database'))

    expect(await screen.findByText('Nog geen API-key ingesteld.')).toBeTruthy()
    expect(fetchMock).toHaveBeenLastCalledWith('/api/settings/bedrock', expect.objectContaining({ method: 'DELETE' }))
  })
})
