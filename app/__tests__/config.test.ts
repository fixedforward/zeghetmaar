// @vitest-environment node
import { describe, it, expect, vi } from 'vitest'

const validConfig = vi.hoisted(() => ({
  aiProviders: { openRouterApiKey: 'key' },
  database: {
    googleJsonFile: { enabled: true, googleDriveFileId: 'file123', serviceAccount: {} },
  },
  auth: {
    nextAuthSecret: 'secret',
    oauth2Providers: {
      google: { enabled: true, clientId: 'id', clientSecret: 'secret', allowedEmails: ['me@example.com'] },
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
  it('defaults the provider to googleJsonFile', () => {
    expect(validateConfig(withDatabase({})).database.provider).toBe('googleJsonFile')
  })

  it('throws when the mongodb provider has no uri', () => {
    expect(() => validateConfig(withDatabase({ provider: 'mongodb' }))).toThrow(/database\.mongodb\.uri/)
  })

  it('accepts the mongodb provider and defaults dbName to zeghetmaar', () => {
    const result = validateConfig(withDatabase({ provider: 'mongodb', mongodb: { uri: 'mongodb://localhost:27017' } }))

    expect(result.database.provider).toBe('mongodb')
    expect(result.database.mongodb).toEqual({ uri: 'mongodb://localhost:27017', dbName: 'zeghetmaar' })
  })

  it('throws for an unknown provider', () => {
    expect(() => validateConfig(withDatabase({ provider: 'postgres' }))).toThrow(/database\.provider/)
  })
})
