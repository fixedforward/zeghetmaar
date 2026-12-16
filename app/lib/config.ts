import { readFileSync } from 'fs'
import path from 'path'

interface GoogleJsonFile {
  enabled: boolean
  googleDriveFileId: string
  serviceAccount: Record<string, unknown>
}

export interface AppConfig {
  aiProviders: {
    openRouterApiKey: string
  }
  database: {
    provider: 'googleJsonFile' | 'mongodb'
    googleJsonFile: GoogleJsonFile
    mongodb?: {
      uri: string
      dbName: string
    }
    googleQuizFolder?: {
      folderId: string
    }
    googleArticlesFolder?: {
      folderId: string
    }
    googleListeningFolder?: {
      folderId: string
    }
    googlePicturesFolder?: {
      folderId: string
    }
  }
  auth: {
    nextAuthSecret: string
    oauth2Providers: {
      google: {
        enabled: boolean
        clientId: string
        clientSecret: string
        allowedEmails: string[]
      }
    }
  }
}

export function validateConfig(raw: Record<string, unknown>): AppConfig {
  const missing: string[] = []

  const ai = raw.aiProviders as Record<string, unknown> | undefined
  if (!ai?.openRouterApiKey) missing.push('aiProviders.openRouterApiKey')

  const db = raw.database as Record<string, unknown> | undefined
  const gj = db?.googleJsonFile as Record<string, unknown> | undefined
  if (!gj) {
    missing.push('database.googleJsonFile')
  } else {
    if (!gj.googleDriveFileId) missing.push('database.googleJsonFile.googleDriveFileId')
    if (!gj.serviceAccount) missing.push('database.googleJsonFile.serviceAccount')
  }

  const auth = raw.auth as Record<string, unknown> | undefined
  if (!auth) {
    missing.push('auth')
  } else {
    if (!auth.nextAuthSecret) missing.push('auth.nextAuthSecret')
    const google = (auth.oauth2Providers as Record<string, unknown> | undefined)?.google as Record<string, unknown> | undefined
    if (!google) {
      missing.push('auth.oauth2Providers.google')
    } else {
      if (!google.clientId) missing.push('auth.oauth2Providers.google.clientId')
      if (!google.clientSecret) missing.push('auth.oauth2Providers.google.clientSecret')
      if (!Array.isArray(google.allowedEmails) || google.allowedEmails.length === 0) missing.push('auth.oauth2Providers.google.allowedEmails')
    }
  }

  const provider = db?.provider ?? 'googleJsonFile'
  if (provider !== 'googleJsonFile' && provider !== 'mongodb') {
    throw new Error(`database.provider must be "googleJsonFile" or "mongodb", got ${JSON.stringify(provider)}`)
  }

  const mongo = db?.mongodb as Record<string, unknown> | undefined
  if (provider === 'mongodb' && !mongo?.uri) missing.push('database.mongodb.uri')

  if (missing.length > 0) {
    throw new Error(`config.json is missing required fields: ${missing.join(', ')}`)
  }

  const database = { ...(db as object), provider } as AppConfig['database']
  if (mongo?.uri) {
    database.mongodb = { uri: mongo.uri as string, dbName: (mongo.dbName as string | undefined) || 'zeghetmaar' }
  } else {
    delete database.mongodb
  }

  return { ...raw, database } as unknown as AppConfig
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
