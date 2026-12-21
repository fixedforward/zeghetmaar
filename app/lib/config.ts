import { readFileSync } from 'fs'
import path from 'path'

export interface BedrockConfig {
  apiKey: string
  region: string
}

export interface AppConfig {
  aiProviders?: {
    bedrock?: BedrockConfig
  }
  database: {
    mongodb: {
      uri: string
      dbName: string
    }
    // Reads the listening and vocabulary folders on Drive.
    serviceAccount: Record<string, unknown>
    googleListeningFolder?: {
      folderId: string
    }
    googleVocabularyFolder?: {
      folderId: string
    }
    googleUsersFolder?: {
      folderId: string
    }
  }
  auth: {
    nextAuthSecret: string
    adminEmail: string
    oauth2Providers: {
      google: {
        clientId: string
        clientSecret: string
      }
    }
  }
}

export function validateConfig(raw: Record<string, unknown>): AppConfig {
  const missing: string[] = []

  const ai = raw.aiProviders as Record<string, unknown> | undefined
  const bedrock = ai?.bedrock as Record<string, unknown> | undefined
  if (bedrock) {
    if (!bedrock.apiKey) missing.push('aiProviders.bedrock.apiKey')
    if (!bedrock.region) missing.push('aiProviders.bedrock.region')
  }

  const db = raw.database as Record<string, unknown> | undefined
  const mongo = db?.mongodb as Record<string, unknown> | undefined
  if (!mongo?.uri) missing.push('database.mongodb.uri')
  if (!db?.serviceAccount) missing.push('database.serviceAccount')

  const auth = raw.auth as Record<string, unknown> | undefined
  if (!auth) {
    missing.push('auth')
  } else {
    if (!auth.nextAuthSecret) missing.push('auth.nextAuthSecret')
    if (typeof auth.adminEmail !== 'string' || auth.adminEmail.trim() === '') missing.push('auth.adminEmail')
    const google = (auth.oauth2Providers as Record<string, unknown> | undefined)?.google as Record<string, unknown> | undefined
    if (!google) {
      missing.push('auth.oauth2Providers.google')
    } else {
      if (!google.clientId) missing.push('auth.oauth2Providers.google.clientId')
      if (!google.clientSecret) missing.push('auth.oauth2Providers.google.clientSecret')
    }
  }

  if (missing.length > 0) {
    throw new Error(`config.json is missing required fields: ${missing.join(', ')}`)
  }

  const database = {
    ...(db as object),
    mongodb: { uri: mongo!.uri as string, dbName: (mongo!.dbName as string | undefined) || 'zeghetmaar' },
  } as AppConfig['database']

  const { allowedEmails: _allowedEmails, ...google } = (auth!.oauth2Providers as { google: Record<string, unknown> }).google
  const authConfig = { ...auth, oauth2Providers: { ...(auth!.oauth2Providers as object), google } }

  return { ...raw, database, auth: authConfig } as unknown as AppConfig
}

function loadConfig(): AppConfig {
  const candidates = [
    path.join(process.cwd(), 'config.json'),
    path.join(process.cwd(), 'app', 'config.json'),
  ]
  let raw: Record<string, unknown> | undefined
  for (const candidate of candidates) {
    try {
      raw = JSON.parse(readFileSync(candidate, 'utf-8'))
      break
    } catch {
      // try next
    }
  }
  if (!raw) {
    throw new Error(`config.json not found. Tried: ${candidates.join(', ')}`)
  }

  return validateConfig(raw)
}

export const config = loadConfig()
