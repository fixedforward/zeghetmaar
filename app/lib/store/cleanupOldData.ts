import type { Db } from 'mongodb'

export interface CleanupReport {
  droppedCollections: { name: string; documents: number }[]
  deletedPracticeDays: number
  deletedCounters: string[]
}

const OLD_COLLECTIONS = ['markedFiles', 'Users']
const OLD_PRACTICE_TYPES = ['quiz']
const OLD_COUNTERS = ['markedFiles']

export async function cleanupOldDataAsync(db: Db, options: { dryRun: boolean }): Promise<CleanupReport> {
  const droppedCollections: CleanupReport['droppedCollections'] = []
  for (const name of OLD_COLLECTIONS) {
    const existing = await db.listCollections({ name }).toArray()
    if (existing.length === 0) continue
    const documents = await db.collection(name).countDocuments()
    if (!options.dryRun) await db.dropCollection(name)
    droppedCollections.push({ name, documents })
  }

  const practiceFilter = { type: { $in: OLD_PRACTICE_TYPES } }
  const practiceDays = db.collection('practiceDays')
  let deletedPracticeDays: number
  if (options.dryRun) {
    deletedPracticeDays = await practiceDays.countDocuments(practiceFilter)
  } else {
    deletedPracticeDays = (await practiceDays.deleteMany(practiceFilter)).deletedCount
  }

  const counters = db.collection<{ _id: string }>('counters')
  const counterFilter = { _id: { $in: OLD_COUNTERS } }
  const deletedCounters = (await counters.find(counterFilter).toArray()).map((counter) => counter._id)
  if (!options.dryRun && deletedCounters.length > 0) await counters.deleteMany(counterFilter)

  return { droppedCollections, deletedPracticeDays, deletedCounters }
}
