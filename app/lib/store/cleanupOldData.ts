import type { Db } from 'mongodb'

export interface CleanupReport {
  droppedCollections: { name: string; documents: number }[]
  deletedPracticeDays: number
  deletedCounters: string[]
}

export async function cleanupOldDataAsync(db: Db, options: { dryRun: boolean }): Promise<CleanupReport> {
  void db
  void options
  throw new Error('Not implemented')
}
