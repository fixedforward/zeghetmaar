// @vitest-environment node
import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest'
import type { Db } from 'mongodb'
import { getEmptyTestDbAsync, startMemoryMongoAsync, stopMemoryMongoAsync, TEST_USER_ID } from './helpers/memoryMongo'
import { createMongoStore, ensureMongoIndexesAsync } from '../lib/store/mongoStore'
import type { Phrase } from '../types'

function newPhrase(word: string): Omit<Phrase, 'id'> {
  return {
    word,
    normalizedWord: word.toLowerCase(),
    meanings: [{ translation: 'iets', examples: [] }],
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  }
}

describe('mongo store', () => {
  let db: Db

  beforeAll(startMemoryMongoAsync, 120_000)
  afterAll(stopMemoryMongoAsync)

  beforeEach(async () => {
    db = await getEmptyTestDbAsync()
  })

  it('rejects a second phrase with the same normalizedWord', async () => {
    await ensureMongoIndexesAsync(db)
    const store = createMongoStore(async () => db, TEST_USER_ID)
    await store.phrases.insertAsync(newPhrase('fiets'))

    await expect(store.phrases.insertAsync(newPhrase('fiets'))).rejects.toThrow(/E11000|duplicate key/)
  })

  it('saves the userId in the stored phrase and leaves it out of the returned phrase', async () => {
    const store = createMongoStore(async () => db, TEST_USER_ID)

    const fiets = await store.phrases.insertAsync(newPhrase('fiets'))

    expect(fiets).not.toHaveProperty('userId')
    expect(await db.collection('phrases').findOne({ _id: fiets.id } as never)).toMatchObject({ userId: TEST_USER_ID })
    expect(await store.phrases.getAllAsync()).toEqual([fiets])
  })

  it('ensureMongoIndexesAsync can run twice', async () => {
    await ensureMongoIndexesAsync(db)

    await expect(ensureMongoIndexesAsync(db)).resolves.toBeUndefined()
  })
})
