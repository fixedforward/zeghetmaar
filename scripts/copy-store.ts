/**
 * One-off copy of everything in the Google Drive store to MongoDB.
 * Safe to run twice: every item is upserted by id, nothing is inserted twice and nothing is deleted.
 * `--dry-run` only reads Drive and prints the counts; Mongo is not contacted.
 * Usage:  npx tsx scripts/copy-store.ts [--dry-run]
 */
import { config } from '../app/lib/config'
import { closeMongoAsync, getMongoDbAsync } from '../app/lib/mongoClient'
import { driveJsonStore } from '../app/lib/store/driveJsonStore'
import { createMongoStore, ensureMongoIndexesAsync, importSnapshotAsync } from '../app/lib/store/mongoStore'
import { countSnapshot, readStoreSnapshotAsync } from '../app/lib/store/snapshot'

async function mainAsync() {
  const driveSnapshot = await readStoreSnapshotAsync(driveJsonStore)
  const driveCounts = countSnapshot(driveSnapshot)
  console.log('Read from Drive:')
  console.table(driveCounts)

  if (process.argv.includes('--dry-run')) {
    console.log('Dry run: nothing written.')
    return
  }

  const mongo = config.database.mongodb
  if (!mongo) {
    console.error('database.mongodb.uri is not configured.')
    process.exit(1)
  }

  try {
    console.log(`Writing to MongoDB database "${mongo.dbName}"...`)
    const db = await getMongoDbAsync()
    await ensureMongoIndexesAsync(db)
    await importSnapshotAsync(db, driveSnapshot)

    const mongoCounts = countSnapshot(await readStoreSnapshotAsync(createMongoStore(async () => db)))
    console.table(Object.fromEntries(Object.keys(driveCounts).map(key => [key, { drive: driveCounts[key], mongo: mongoCounts[key] }])))

    const keys = Object.keys(driveCounts)
    if (keys.some(key => mongoCounts[key] > driveCounts[key])) {
      console.warn('Warning: Mongo has items that are no longer on Drive (the copy only adds and updates, it never deletes).')
    }
    if (keys.some(key => mongoCounts[key] < driveCounts[key])) {
      console.error('Mongo has fewer items than Drive: the copy is incomplete.')
      process.exitCode = 1
    }
  } finally {
    await closeMongoAsync()
  }
}

mainAsync().catch(err => {
  console.error(err)
  process.exit(1)
})
