import { store } from './store'

// Full Drive access: writing into a folder the app didn't make needs more than drive.file.
export const GOOGLE_DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive'

export const GOOGLE_LOGIN_AGAIN = 'Log uit en weer in met Google om afbeeldingen in Drive op te slaan.'

export async function saveGoogleRefreshTokenAsync(
  email: string | null | undefined,
  refreshToken: string | null | undefined,
): Promise<void> {
  if (!email || !refreshToken) return
  try {
    await store.settings.setGoogleRefreshTokenAsync(email, refreshToken)
  } catch (err) {
    console.error('[auth] Failed to save the Google refresh token:', err)
  }
}

// Google answers invalid_grant when the refresh token expired or was revoked.
export function isInvalidGrantError(err: unknown): boolean {
  return (err as { response?: { data?: { error?: string } } } | null)?.response?.data?.error === 'invalid_grant'
}
