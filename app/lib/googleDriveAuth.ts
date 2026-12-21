// Full Drive access: writing into a folder the app didn't make needs more than drive.file.
export const GOOGLE_DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive'

// Google answers invalid_grant when the refresh token expired or was revoked.
export function isInvalidGrantError(err: unknown): boolean {
  return (err as { response?: { data?: { error?: string } } } | null)?.response?.data?.error === 'invalid_grant'
}
