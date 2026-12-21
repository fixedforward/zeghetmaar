/**
 * Startup wrapper: checks MongoDB, then launches Next.js.
 * Usage:  tsx scripts/startup.ts dev | start
 */
import { spawn } from 'child_process'
import { config } from '../app/lib/config'
import { closeMongoAsync, getMongoDbAsync } from '../app/lib/mongoClient'
import { migrateToUsersAsync } from '../app/lib/store/migrateToUsers'

const mode = process.argv[2] ?? 'dev'

if (mode !== 'dev' && mode !== 'start') {
  console.error(`[startup] Unknown mode "${mode}". Use "dev" or "start".`)
  process.exit(1)
}

async function checkMongoAsync() {
  console.log('[startup] Checking MongoDB...')
  try {
    const db = await getMongoDbAsync()
    await db.command({ ping: 1 })
    // Also creates the indexes.
    const { tagged } = await migrateToUsersAsync(db, config.auth.adminEmail)
    const counts = Object.entries(tagged).filter(([, count]) => count > 0).map(([name, count]) => `${name} ${count}`)
    console.log(counts.length > 0 ? `[startup] Gave the admin user's id to: ${counts.join(', ')}` : '[startup] No documents to give a userId.')
    await closeMongoAsync()
    console.log('[startup] MongoDB check passed.')
  } catch (err) {
    console.error('[startup] MongoDB check failed — Next.js not started.')
    console.error(err)
    process.exit(1)
  }
}

async function mainAsync() {
  await checkMongoAsync()

  const child = spawn('npx', ['next', mode], {
    stdio: 'inherit',
    shell: false,
  })

  child.on('exit', (code) => {
    process.exit(code ?? 0)
  })
}

mainAsync()
