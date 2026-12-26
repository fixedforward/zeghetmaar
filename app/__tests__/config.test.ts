// @vitest-environment node
import { describe, it, expect, vi } from 'vitest'

const validConfig = vi.hoisted(() => ({
  aiProviders: {} as Record<string, unknown>,
  database: {
    mongodb: { uri: 'mongodb://localhost:27017', dbName: 'Zeghetmaar' } as { uri?: string; dbName?: string },
    serviceAccount: { client_email: 'robot@example.iam.gserviceaccount.com' } as Record<string, unknown> | undefined,
  },
  auth: {
    nextAuthSecret: 'secret',
    adminEmail: 'me@example.com' as string | undefined,
    oauth2Providers: {
      google: { clientId: 'id', clientSecret: 'secret' } as Record<string, unknown>,
    },
  },
}))

vi.mock('fs', () => ({
  readFileSync: vi.fn(() => JSON.stringify(validConfig)),
  default: { readFileSync: vi.fn(() => JSON.stringify(validConfig)) },
}))

import { validateConfig } from '../lib/config'

function withDatabase(extra: Record<string, unknown>): Record<string, unknown> {
  return { ...validConfig, database: { ...validConfig.database, ...extra } }
}

describe('validateConfig', () => {
  it('keeps the mongodb settings and the service account', () => {
    const result = validateConfig(withDatabase({}))

    expect(result.database.mongodb).toEqual({ uri: 'mongodb://localhost:27017', dbName: 'Zeghetmaar' })
    expect(result.database.serviceAccount).toEqual({ client_email: 'robot@example.iam.gserviceaccount.com' })
  })

  it('defaults dbName to zeghetmaar', () => {
    const result = validateConfig(withDatabase({ mongodb: { uri: 'mongodb://localhost:27017' } }))

    expect(result.database.mongodb.dbName).toBe('zeghetmaar')
  })

  it('throws when the mongodb uri is missing', () => {
    expect(() => validateConfig(withDatabase({ mongodb: {} }))).toThrow(/database\.mongodb\.uri/)
    expect(() => validateConfig(withDatabase({ mongodb: undefined }))).toThrow(/database\.mongodb\.uri/)
  })

  it('throws when the service account is missing', () => {
    expect(() => validateConfig(withDatabase({ serviceAccount: undefined }))).toThrow(/database\.serviceAccount/)
  })

  it('keeps the admin email', () => {
    expect(validateConfig(validConfig).auth.adminEmail).toBe('me@example.com')
  })

  it('throws when the admin email is missing or empty', () => {
    const withAdminEmail = (adminEmail: unknown) => ({ ...validConfig, auth: { ...validConfig.auth, adminEmail } })

    expect(() => validateConfig(withAdminEmail(undefined))).toThrow(/auth\.adminEmail/)
    expect(() => validateConfig(withAdminEmail(''))).toThrow(/auth\.adminEmail/)
  })

  it('ignores a leftover allowedEmails', () => {
    const google = { ...validConfig.auth.oauth2Providers.google, allowedEmails: ['old@example.com'] }

    const result = validateConfig({ ...validConfig, auth: { ...validConfig.auth, oauth2Providers: { google } } })

    expect(result.auth.oauth2Providers.google).not.toHaveProperty('allowedEmails')
  })

  it('keeps an optional bedrock provider', () => {
    const bedrock = { apiKey: 'bedrock-key', region: 'us-east-1' }

    const result = validateConfig({ ...validConfig, aiProviders: { ...validConfig.aiProviders, bedrock } })

    expect(result.aiProviders?.bedrock).toEqual(bedrock)
  })

  it('throws when the bedrock provider misses its key or region', () => {
    const withBedrock = (bedrock: Record<string, unknown>) => ({ ...validConfig, aiProviders: { ...validConfig.aiProviders, bedrock } })

    expect(() => validateConfig(withBedrock({ region: 'us-east-1' }))).toThrow(/aiProviders\.bedrock\.apiKey/)
    expect(() => validateConfig(withBedrock({ apiKey: 'k' }))).toThrow(/aiProviders\.bedrock\.region/)
  })

  it('keeps an optional self-hosted model', () => {
    const selfHosted = { baseUrl: 'http://gpu-box.tail1234.ts.net:11434/v1', model: 'qwen3:8b', apiKey: 'secret' }

    const result = validateConfig({ ...validConfig, aiProviders: { ...validConfig.aiProviders, selfHosted } })

    expect(result.aiProviders?.selfHosted).toEqual(selfHosted)
  })

  it('throws when the self-hosted model misses its url or model name, or the url is not http(s)', () => {
    const withModel = (selfHosted: Record<string, unknown>) => ({ ...validConfig, aiProviders: { ...validConfig.aiProviders, selfHosted } })

    expect(() => validateConfig(withModel({ model: 'qwen3:8b' }))).toThrow(/aiProviders\.selfHosted\.baseUrl/)
    expect(() => validateConfig(withModel({ baseUrl: 'gpu-box:11434/v1', model: 'qwen3:8b' }))).toThrow(/aiProviders\.selfHosted\.baseUrl/)
    expect(() => validateConfig(withModel({ baseUrl: 'http://gpu-box:11434/v1' }))).toThrow(/aiProviders\.selfHosted\.model/)
  })

  it('accepts a config without an AI provider and ignores a leftover OpenRouter key', () => {
    expect(() => validateConfig({ ...validConfig, aiProviders: undefined })).not.toThrow()
    expect(() => validateConfig({ ...validConfig, aiProviders: { openRouterApiKey: 'sk-or-old' } })).not.toThrow()
  })

  it('keeps the optional users folder', () => {
    const result = validateConfig(withDatabase({ googleUsersFolder: { folderId: 'users-1' } }))

    expect(result.database.googleUsersFolder?.folderId).toBe('users-1')
  })

  it('accepts a config without a users folder', () => {
    expect(validateConfig(withDatabase({})).database.googleUsersFolder).toBeUndefined()
  })

  it('ignores a leftover provider key', () => {
    expect(() => validateConfig(withDatabase({ provider: 'mongodb' }))).not.toThrow()
  })
})
