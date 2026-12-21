import { getMongoDbAsync } from '../mongoClient'
import { createGlobalMongoStore, createMongoStore } from './mongoStore'
import type { GlobalStore, UserStore } from './types'

export function storeForUser(userId: string): UserStore {
  return createMongoStore(getMongoDbAsync, userId)
}

export const store: GlobalStore = createGlobalMongoStore(getMongoDbAsync)
