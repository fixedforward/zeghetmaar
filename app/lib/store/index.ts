import { getMongoDbAsync } from '../mongoClient'
import { createGlobalMongoStore, createMongoStore } from './mongoStore'
import type { AppStore } from './types'

export const store: AppStore = { ...createGlobalMongoStore(getMongoDbAsync), ...createMongoStore(getMongoDbAsync, '') }
