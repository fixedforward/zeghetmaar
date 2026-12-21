import type { Db } from 'mongodb'

export async function migrateToUsersAsync(_db: Db, _adminEmail: string): Promise<{ adminId: string; tagged: Record<string, number> }> {
  throw new Error('Not implemented')
}
