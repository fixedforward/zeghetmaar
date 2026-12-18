/**
 * Startup wrapper: checks MongoDB, then launches Next.js.
 * Usage:  tsx scripts/startup.ts dev | start
 */
import { spawn } from 'child_process'
import { closeMongoAsync, getMongoDbAsync } from '../app/lib/mongoClient'
import { ensureMongoIndexesAsync } from '../app/lib/store/mongoStore'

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
    await ensureMongoIndexesAsync(db)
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
