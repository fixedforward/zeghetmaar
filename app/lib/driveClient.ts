import path from 'path'
import { writeFileSync } from 'fs'
import { randomUUID } from 'crypto'
import { google } from 'googleapis'
import { config } from './config'

// Write the embedded service account to a unique tmp file to avoid conflicts with parallel instances.
const SA_TMP_PATH = path.join('/tmp', `google-sa-${randomUUID()}.json`)
writeFileSync(SA_TMP_PATH, JSON.stringify(config.database.googleJsonFile.serviceAccount), 'utf-8')

export function getDriveClient() {
  const auth = new google.auth.GoogleAuth({
    keyFile: SA_TMP_PATH,
    scopes: ['https://www.googleapis.com/auth/drive'],
  })
  return google.drive({ version: 'v3', auth })
}
