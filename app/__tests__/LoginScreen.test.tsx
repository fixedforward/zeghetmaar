import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { signIn } from 'next-auth/react'
import { LoginScreen } from '../components/LoginScreen'

vi.mock('next-auth/react', () => ({ signIn: vi.fn() }))

const signInMock = vi.mocked(signIn)

function renderScreen(props: { authError?: string | null; onDismissError?: () => void; onSignIn?: () => void } = {}) {
  render(
    <LoginScreen
      authError={props.authError ?? null}
      onDismissError={props.onDismissError ?? vi.fn()}
      onSignIn={props.onSignIn ?? vi.fn()}
    />,
  )
}

function fill(email: string, password: string) {
  fireEvent.change(screen.getByLabelText('E-mailadres'), { target: { value: email } })
  fireEvent.change(screen.getByLabelText('Wachtwoord'), { target: { value: password } })
}

beforeEach(() => {
  signInMock.mockReset()
})

describe('LoginScreen', () => {
  it('disables Inloggen until both fields are filled', () => {
    renderScreen()
    const button = screen.getByRole('button', { name: 'Inloggen' }) as HTMLButtonElement
    expect(button.disabled).toBe(true)

    fireEvent.change(screen.getByLabelText('E-mailadres'), { target: { value: 'ann@example.com' } })
    expect(button.disabled).toBe(true)

    fireEvent.change(screen.getByLabelText('Wachtwoord'), { target: { value: 'geheim-wachtwoord' } })
    expect(button.disabled).toBe(false)
  })

  it('hides the password as it is typed', () => {
    renderScreen()
    expect((screen.getByLabelText('Wachtwoord') as HTMLInputElement).type).toBe('password')
  })

  it('signs in with the credentials provider without a redirect', async () => {
    signInMock.mockResolvedValue({ error: undefined, code: undefined, ok: true, status: 200, url: '/' })
    renderScreen()

    fill('ann@example.com', 'geheim-wachtwoord')
    fireEvent.click(screen.getByRole('button', { name: 'Inloggen' }))

    await waitFor(() => expect(signInMock).toHaveBeenCalledWith('credentials', {
      email: 'ann@example.com',
      password: 'geheim-wachtwoord',
      redirect: false,
    }))
  })

  it('shows an error when the answer has an error', async () => {
    signInMock.mockResolvedValue({ error: 'CredentialsSignin', code: 'credentials', ok: false, status: 401, url: null })
    renderScreen()

    fill('ann@example.com', 'verkeerd-wachtwoord')
    fireEvent.click(screen.getByRole('button', { name: 'Inloggen' }))

    expect(await screen.findByText('E-mailadres of wachtwoord klopt niet.')).toBeTruthy()
  })

  it('calls onSignIn from the Google button', () => {
    const onSignIn = vi.fn()
    renderScreen({ onSignIn })

    fireEvent.click(screen.getByRole('button', { name: 'Inloggen met Google' }))

    expect(onSignIn).toHaveBeenCalledTimes(1)
  })

  it('shows the auth error banner and closes it', () => {
    const onDismissError = vi.fn()
    renderScreen({ authError: 'Dit account heeft geen toegang.', onDismissError })

    expect(screen.getByText('Dit account heeft geen toegang.')).toBeTruthy()
    fireEvent.click(screen.getByTitle('Sluiten'))

    expect(onDismissError).toHaveBeenCalledTimes(1)
  })
})
