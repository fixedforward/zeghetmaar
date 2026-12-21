/**
 * Removes data of features that no longer exist.
 * Usage:  tsx scripts/cleanupOldData.ts          (dry run, only reports)
 *         tsx scripts/cleanupOldData.ts --yes    (really deletes)
 */
import { closeMongoAsync, getMongoDbAsync } from '../app/lib/mongoClient'
import { cleanupOldDataAsync } from '../app/lib/store/cleanupOldData'

const dryRun = !process.argv.includes('--yes')

async function mainAsync() {
  console.log(`[cleanup] ${dryRun ? 'Dry run, nothing is deleted.' : 'Deleting old data.'}`)
  try {
    const db = await getMongoDbAsync()
    const report = await cleanupOldDataAsync(db, { dryRun })
    const verb = dryRun ? 'Would drop' : 'Dropped'
    for (const { name, documents } of report.droppedCollections) {
      console.log(`[cleanup] ${verb} collection ${name} (${documents} documents)`)
    }
    console.log(`[cleanup] ${dryRun ? 'Would delete' : 'Deleted'} ${report.deletedPracticeDays} old practice days`)
    console.log(`[cleanup] ${dryRun ? 'Would delete' : 'Deleted'} ${report.deletedCounters.length} old counters`)
    if (dryRun) console.log('[cleanup] Make a backup, then run again with --yes to delete.')
  } catch (err) {
    console.error('[cleanup] Failed.')
    console.error(err)
    process.exitCode = 1
  } finally {
    await closeMongoAsync()
  }
}

mainAsync()
