import { config } from '../config'
import { getMongoDbAsync } from '../mongoClient'
import { driveJsonStore } from './driveJsonStore'
import { createMongoStore } from './mongoStore'
import type { AppStore } from './types'

export const store: AppStore = config.database.provider === 'mongodb' ? createMongoStore(getMongoDbAsync) : driveJsonStore
