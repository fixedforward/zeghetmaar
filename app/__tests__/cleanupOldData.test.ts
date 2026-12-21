// @vitest-environment node
import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest'
import type { Db } from 'mongodb'
import { getEmptyTestDbAsync, startMemoryMongoAsync, stopMemoryMongoAsync } from './helpers/memoryMongo'
import { cleanupOldDataAsync } from '../lib/store/cleanupOldData'

const SEEDED_REPORT = {
  droppedCollections: [
    { name: 'markedFiles', documents: 3 },
    { name: 'Users', documents: 1 },
  ],
  deletedPracticeDays: 2,
  deletedCounters: ['markedFiles'],
}

async function seedAsync(db: Db): Promise<void> {
  await db.collection('markedFiles').insertMany([{ _id: 'a' }, { _id: 'b' }, { _id: 'c' }] as never[])
  await db.collection('Users').insertOne({ _id: 'old-user' } as never)
  await db.collection('users').insertOne({ _id: 'new-user', email: 'ann@example.com' } as never)
  await db.collection('practiceDays').insertMany([
    { _id: 'q1', type: 'quiz', date: '2026-01-01' },
    { _id: 'q2', type: 'quiz', date: '2026-01-02' },
    { _id: 'v1', type: 'voorzetsels', date: '2026-01-01' },
    { _id: 't1', type: 'taaleilanden', date: '2026-01-01' },
  ] as never[])
  await db.collection('counters').insertMany([
    { _id: 'markedFiles', seq: 3 },
    { _id: 'phrases', seq: 1 },
  ] as never[])
  await db.collection('phrases').insertOne({ _id: 'p1', word: 'fiets' } as never)
}

async function collectionNamesAsync(db: Db): Promise<string[]> {
  const collections = await db.listCollections().toArray()
  return collections.map((collection) => collection.name).sort()
}

describe('cleanupOldDataAsync', () => {
  let db: Db

  beforeAll(startMemoryMongoAsync, 120_000)
  afterAll(stopMemoryMongoAsync)

  beforeEach(async () => {
    db = await getEmptyTestDbAsync()
    await seedAsync(db)
  })

  it('a dry run reports the old data and changes nothing', async () => {
    const report = await cleanupOldDataAsync(db, { dryRun: true })

    expect(report).toEqual(SEEDED_REPORT)
    expect(await collectionNamesAsync(db)).toEqual(
      ['Users', 'counters', 'markedFiles', 'phrases', 'practiceDays', 'users'],
    )
    expect(await db.collection('markedFiles').countDocuments()).toBe(3)
    expect(await db.collection('Users').countDocuments()).toBe(1)
    expect(await db.collection('practiceDays').countDocuments({ type: 'quiz' })).toBe(2)
    expect(await db.collection('counters').countDocuments({ _id: 'markedFiles' as never })).toBe(1)
  })

  it('a real run drops and deletes exactly the old data', async () => {
    const report = await cleanupOldDataAsync(db, { dryRun: false })

    expect(report).toEqual(SEEDED_REPORT)
    const names = await collectionNamesAsync(db)
    expect(names).not.toContain('markedFiles')
    expect(names).not.toContain('Users')
    expect(await db.collection('practiceDays').countDocuments({ type: 'quiz' })).toBe(0)
    expect(await db.collection('counters').countDocuments({ _id: 'markedFiles' as never })).toBe(0)
  })

  it('keeps the data that is still in use', async () => {
    await cleanupOldDataAsync(db, { dryRun: false })

    const practiceDays = await db.collection('practiceDays').find().toArray()
    expect(practiceDays.map((day) => day.type).sort()).toEqual(['taaleilanden', 'voorzetsels'])
    expect(await db.collection('users').countDocuments()).toBe(1)
    expect(await db.collection('phrases').countDocuments()).toBe(1)
    expect(await db.collection('counters').countDocuments({ _id: 'phrases' as never })).toBe(1)
  })

  it('a second real run reports nothing', async () => {
    await cleanupOldDataAsync(db, { dryRun: false })

    const report = await cleanupOldDataAsync(db, { dryRun: false })

    expect(report).toEqual({ droppedCollections: [], deletedPracticeDays: 0, deletedCounters: [] })
  })
})
