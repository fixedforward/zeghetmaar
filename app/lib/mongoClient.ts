import { MongoClient, type Db } from 'mongodb'
import { config } from './config'

const globalForMongo = global as typeof globalThis & { _mongoClientPromise?: Promise<MongoClient> }

export async function getMongoDbAsync(): Promise<Db> {
  const mongo = config.database.mongodb
  if (!mongo) {
    throw new Error('database.mongodb.uri is not configured.')
  }
  if (!globalForMongo._mongoClientPromise) {
    const promise = new MongoClient(mongo.uri).connect()
    // A failed connect must not stay cached, or the app stays broken until restart.
    promise.catch(() => {
      if (globalForMongo._mongoClientPromise === promise) globalForMongo._mongoClientPromise = undefined
    })
    globalForMongo._mongoClientPromise = promise
  }
  const client = await globalForMongo._mongoClientPromise
  return client.db(mongo.dbName)
}

export async function closeMongoAsync(): Promise<void> {
  const promise = globalForMongo._mongoClientPromise
  globalForMongo._mongoClientPromise = undefined
  if (promise) {
    const client = await promise
    await client.close()
  }
}
