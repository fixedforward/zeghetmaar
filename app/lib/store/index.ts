import { getMongoDbAsync } from '../mongoClient'
import { createMongoStore } from './mongoStore'
import type { AppStore } from './types'

export const store: AppStore = createMongoStore(getMongoDbAsync)
