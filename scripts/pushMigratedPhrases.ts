// One-off script: pushes the migrated `meanings` shape back to the live
// Drive file. Backs up the current raw content first, then forces a full
// rewrite via a no-op phrases.updateAsync() call — phrases.updateAsync() always re-serializes
// the ENTIRE list (already migrated in memory by phrases.getAllAsync()), which is
// the same thing that would happen automatically on your next real edit.
import { writeFileSync } from 'fs'
import path from 'path'
import { getDriveClient } from '../app/lib/driveClient'
import { driveJsonStore } from '../app/lib/store/driveJsonStore'
import { config } from '../app/lib/config'

async function main() {
  const fileId = config.database.googleJsonFile.googleDriveFileId
  const drive = getDriveClient()

  const raw = await drive.files.get({ fileId, alt: 'media' }, { responseType: 'text' })
  const backupPath = path.join(process.cwd(), 'scripts', 'pre-migration-backup.json')
  writeFileSync(backupPath, raw.data as string, 'utf-8')
  console.log(`Backed up current Drive content to ${backupPath}`)

  const words = await driveJsonStore.phrases.getAllAsync()
  if (words.length === 0) {
    console.log('No phrases found — nothing to push.')
    return
  }

  const updated = await driveJsonStore.phrases.updateAsync(words[0].id, {})
  if (!updated) throw new Error('updateAsync returned null — push failed.')
  console.log(`Pushed ${words.length} migrated phrases back to Drive.`)
}

main().catch(err => {
  console.error(err)
  process.exit(1)
})
