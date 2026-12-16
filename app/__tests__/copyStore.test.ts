// @vitest-environment node
import { describe, it, expect, vi, beforeAll, afterAll, beforeEach, afterEach } from 'vitest'
import type { Db } from 'mongodb'
import { resetFakeDriveFile } from './helpers/fakeDrive'
import { getEmptyTestDbAsync, startMemoryMongoAsync, stopMemoryMongoAsync } from './helpers/memoryMongo'

vi.mock('../lib/config', () => ({
  config: { database: { googleJsonFile: { googleDriveFileId: 'file123', serviceAccount: {} } } },
}))
vi.mock('../lib/driveClient', async () => {
  const { fakeDriveClient } = await import('./helpers/fakeDrive')
  return { getDriveClient: () => fakeDriveClient }
})

import { driveJsonStore } from '../lib/store/driveJsonStore'
import { createMongoStore, ensureMongoIndexesAsync, importSnapshotAsync } from '../lib/store/mongoStore'
import { countSnapshot, readStoreSnapshotAsync } from '../lib/store/snapshot'
import type { AppStore } from '../lib/store/types'
import type { Phrase } from '../types'

beforeAll(startMemoryMongoAsync, 120_000)
afterAll(stopMemoryMongoAsync)

const START = new Date('2026-12-16T10:00:00.000Z')
const SAME_UPDATED_AT = '2026-06-01T00:00:00.000Z'

function newPhrase(word: string, extra: Partial<Omit<Phrase, 'id'>> = {}): Omit<Phrase, 'id'> {
  return {
    word,
    normalizedWord: word.toLowerCase(),
    meanings: [{ translation: 'iets', examples: [] }],
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...extra,
  }
}

function tick(): void {
  vi.setSystemTime(new Date(Date.now() + 60_000))
}

async function fillDriveAsync(): Promise<void> {
  const source = driveJsonStore
  await source.phrases.insertAsync(newPhrase('a', { updatedAt: SAME_UPDATED_AT, tags: ['werk'] }))
  tick()
  await source.phrases.insertAsync(newPhrase('b', { updatedAt: SAME_UPDATED_AT, picture: 'pic1' }))
  tick()
  await source.phrases.insertAsync(newPhrase('c', { updatedAt: SAME_UPDATED_AT, tags: ['reizen', 'werk'] }))
  tick()
  await source.phrases.insertAsync(newPhrase('d', { updatedAt: '2026-02-01T00:00:00.000Z' }))
  tick()

  await source.practiceLog.markDateAsync('quiz', '2026-12-14')
  await source.practiceLog.markDateAsync('quiz', '2026-12-15')
  await source.practiceLog.markDateAsync('cloze', '2026-12-15')

  await source.markedFiles.setMarkedAsync('quiz', 'quizFile1', true)
  await source.markedFiles.setMarkedAsync('quiz', 'quizFile2', true)
  await source.markedFiles.setMarkedAsync('articles', 'articleFile1', true)

  await source.listeningLinks.addAsync('Eerste video', 'https://www.youtube.com/watch?v=aaa')
  tick()
  const links = await source.listeningLinks.addAsync('Tweede video', 'https://www.youtube.com/watch?v=bbb')
  tick()
  await source.listeningLinks.updateAsync(links[0].id, {
    positionSeconds: 83,
    phrases: [{ id: 'lp1', text: 'zo maar', imported: false, seconds: 12 }],
  })

  await source.languageIslands.addAsync('I would like to')
  tick()
  const islands = await source.languageIslands.addAsync('By the way')
  tick()
  await source.languageIslands.updateAsync(islands[0].id, { options: ['trouwens', 'overigens'] })

  await source.usefulLinks.addAsync('Eerste', 'https://example.com/1')
  tick()
  await source.usefulLinks.addAsync('Tweede', 'https://example.com/2')
  tick()

  await source.notes.addAsync('Notitie 1', 'tekst een')
  tick()
  await source.notes.addAsync('Notitie 2', 'tekst twee')
  tick()

  await source.hardToHear.addAsync('Video Een', 'zin twee', 20, 24)
  await source.hardToHear.addAsync('Video Een', 'zin een', 10, 14)
  await source.hardToHear.addAsync('Video Twee', 'zin drie', 5)
}

describe('copy Drive to Mongo', () => {
  let db: Db
  let mongo: AppStore

  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(START)
    resetFakeDriveFile(JSON.stringify({ usefulLinks: [] }))
    db = await getEmptyTestDbAsync()
    await ensureMongoIndexesAsync(db)
    mongo = createMongoStore(async () => db)
    await fillDriveAsync()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('after the copy, Mongo reads the same as Drive', async () => {
    const source = await readStoreSnapshotAsync(driveJsonStore)
    expect(source.phrases.map(p => p.word)).toEqual(['a', 'b', 'c', 'd'])

    await importSnapshotAsync(db, source)

    expect(await readStoreSnapshotAsync(mongo)).toEqual(source)
  })

  it('copying twice gives the same result', async () => {
    const source = await readStoreSnapshotAsync(driveJsonStore)

    await importSnapshotAsync(db, source)
    await importSnapshotAsync(db, source)

    expect(await readStoreSnapshotAsync(mongo)).toEqual(source)
  })

  it('items added after the copy land in the right place', async () => {
    const source = await readStoreSnapshotAsync(driveJsonStore)
    await importSnapshotAsync(db, source)

    const notes = await mongo.notes.addAsync('Nieuw', 'nieuwe tekst')
    const links = await mongo.usefulLinks.addAsync('Nieuw', 'https://example.com/3')
    await mongo.phrases.insertAsync(newPhrase('e', { updatedAt: SAME_UPDATED_AT }))

    expect(notes[0].title).toBe('Nieuw')
    expect(links[links.length - 1].title).toBe('Nieuw')
    expect((await mongo.phrases.getAllAsync()).map(p => p.word)).toEqual(['a', 'b', 'c', 'e', 'd'])
  })

  it('countSnapshot counts each list', async () => {
    const source = await readStoreSnapshotAsync(driveJsonStore)

    expect(countSnapshot(source)).toEqual({
      phrases: 4,
      practiceDays: 3,
      markedFiles: 3,
      listeningLinks: 2,
      languageIslands: 2,
      usefulLinks: 2,
      notes: 2,
      hardToHearLines: 3,
    })
  })
})
