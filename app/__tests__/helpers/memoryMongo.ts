import { afterAll, beforeAll, beforeEach, type Mock } from 'vitest'
import { MongoClient, type Db } from 'mongodb'
import { MongoMemoryServer } from 'mongodb-memory-server-core'
import { createGlobalMongoStore, createMongoStore, ensureMongoIndexesAsync } from '../../lib/store/mongoStore'
import type { AppStore } from '../../lib/store/types'

const TEST_DB_NAME = 'zeghetmaar_test'

export const TEST_USER_ID = 'test-user'

let server: MongoMemoryServer | null = null
let client: MongoClient | null = null

export async function startMemoryMongoAsync(): Promise<void> {
  server = await MongoMemoryServer.create()
  client = await MongoClient.connect(server.getUri())
}

export async function getEmptyTestDbAsync(): Promise<Db> {
  if (!client) throw new Error('Call startMemoryMongoAsync first.')
  const db = client.db(TEST_DB_NAME)
  await db.dropDatabase()
  return db
}

export async function stopMemoryMongoAsync(): Promise<void> {
  await client?.close()
  await server?.stop()
  client = null
  server = null
}

// Fills the given (mocked) store with a Mongo store on a fresh, empty in-memory database before each test.
// A given storeForUser mock builds each user's store on that same database.
export function useMemoryMongoStore(store: AppStore, storeForUser?: Mock): void {
  beforeAll(startMemoryMongoAsync, 120_000)
  afterAll(stopMemoryMongoAsync)
  beforeEach(async () => {
    const db = await getEmptyTestDbAsync()
    await ensureMongoIndexesAsync(db)
    Object.assign(store, createGlobalMongoStore(async () => db), createMongoStore(async () => db, TEST_USER_ID))
    storeForUser?.mockImplementation((userId: string) => createMongoStore(async () => db, userId))
  })
}
