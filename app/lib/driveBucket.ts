import type { NextRequest } from 'next/server'

export const DRIVE_NOT_CONNECTED = 'Drive is niet gekoppeld. Vraag de beheerder om Drive te koppelen.'

export function buildDriveConnectUrl(_origin: string, _state: string): string {
  throw new Error('Not implemented')
}

export function requestOrigin(_req: NextRequest): string {
  throw new Error('Not implemented')
}

export async function exchangeDriveCodeAsync(_origin: string, _code: string): Promise<{ email: string; refreshToken: string }> {
  throw new Error('Not implemented')
}
