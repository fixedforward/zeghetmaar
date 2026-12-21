import path from 'path'
import { writeFileSync } from 'fs'
import { randomUUID } from 'crypto'
import { google } from 'googleapis'
import { config } from './config'

// Write the embedded service account to a unique tmp file to avoid conflicts with parallel instances.
const SA_TMP_PATH = path.join('/tmp', `google-sa-${randomUUID()}.json`)
writeFileSync(SA_TMP_PATH, JSON.stringify(config.database.serviceAccount), 'utf-8')

export function getDriveClient() {
  const auth = new google.auth.GoogleAuth({
    keyFile: SA_TMP_PATH,
    scopes: ['https://www.googleapis.com/auth/drive'],
  })
  return google.drive({ version: 'v3', auth })
}

export function getUserOAuthClient(refreshToken: string) {
  const { clientId, clientSecret } = config.auth.oauth2Providers.google
  const auth = new google.auth.OAuth2(clientId, clientSecret)
  auth.setCredentials({ refresh_token: refreshToken })
  return auth
}

// Writes as the Drive bucket owner, with the refresh token saved for them.
export function getUserDriveClient(refreshToken: string) {
  return google.drive({ version: 'v3', auth: getUserOAuthClient(refreshToken) })
}
