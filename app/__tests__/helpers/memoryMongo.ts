import { MongoClient, type Db } from 'mongodb'
import { MongoMemoryServer } from 'mongodb-memory-server-core'

const TEST_DB_NAME = 'zeghetmaar_test'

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
