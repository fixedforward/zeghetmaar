// @vitest-environment node
import { describe, it, expect, vi } from 'vitest'

const validConfig = vi.hoisted(() => ({
  aiProviders: { openRouterApiKey: 'key' },
  database: {
    mongodb: { uri: 'mongodb://localhost:27017', dbName: 'Zeghetmaar' } as { uri?: string; dbName?: string },
    serviceAccount: { client_email: 'robot@example.iam.gserviceaccount.com' } as Record<string, unknown> | undefined,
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

  it('ignores a leftover provider key', () => {
    expect(() => validateConfig(withDatabase({ provider: 'mongodb' }))).not.toThrow()
  })
})
