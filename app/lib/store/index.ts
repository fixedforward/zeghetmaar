import { config } from '../config'
import { getMongoDbAsync } from '../mongoClient'
import { createGlobalMongoStore, createMongoStore } from './mongoStore'
import type { AppStore, UserStore } from './types'

export function storeForUser(userId: string): UserStore {
  return createMongoStore(getMongoDbAsync, userId)
}

const globalStore = createGlobalMongoStore(getMongoDbAsync)

let adminId: string | undefined

async function adminIdAsync(): Promise<string> {
  if (adminId) return adminId
  const admin = await globalStore.users.getByEmailAsync(config.auth.adminEmail)
  if (!admin) throw new Error(`Admin user ${config.auth.adminEmail} not found. Startup creates it.`)
  adminId = admin.id
  return adminId
}

// The routes act as the admin until they use the logged-in user.
export const store: AppStore = { ...globalStore, ...createMongoStore(getMongoDbAsync, adminIdAsync) }
