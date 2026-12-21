import type { Db } from 'mongodb'
import { createGlobalMongoStore, ensureMongoIndexesAsync, USER_COLLECTIONS } from './mongoStore'

const OLD_INDEXES = [
  { collection: 'phrases', name: 'normalizedWord_1' },
  { collection: 'practiceDays', name: 'type_1_date_1' },
  { collection: 'hardToHearPhrases', name: 'videoKey_1_seconds_1' },
]

export async function migrateToUsersAsync(db: Db, adminEmail: string): Promise<{ adminId: string; tagged: Record<string, number> }> {
  const admin = await createGlobalMongoStore(async () => db).users.ensureAdminAsync(adminEmail)

  const tagged: Record<string, number> = {}
  for (const collection of USER_COLLECTIONS) {
    const result = await db.collection(collection).updateMany({ userId: { $exists: false } }, { $set: { userId: admin.id } })
    tagged[collection] = result.modifiedCount
  }

  for (const { collection, name } of OLD_INDEXES) {
    if (await db.collection(collection).indexExists(name)) await db.collection(collection).dropIndex(name)
  }
  await ensureMongoIndexesAsync(db)

  return { adminId: admin.id, tagged }
}
