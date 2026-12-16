import type { Db } from 'mongodb'
import type { StoreSnapshot } from './snapshot'
import type { AppStore } from './types'

export function createMongoStore(getDbAsync: () => Promise<Db>): AppStore {
  throw new Error('Not implemented')
}

export async function ensureMongoIndexesAsync(db: Db): Promise<void> {
  throw new Error('Not implemented')
}

export async function importSnapshotAsync(db: Db, snapshot: StoreSnapshot): Promise<void> {
  throw new Error('Not implemented')
}
