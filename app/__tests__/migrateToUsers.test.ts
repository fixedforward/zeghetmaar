// @vitest-environment node
import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest'
import type { Db } from 'mongodb'
import { getEmptyTestDbAsync, startMemoryMongoAsync, stopMemoryMongoAsync } from './helpers/memoryMongo'
import { createMongoStore } from '../lib/store/mongoStore'
import { migrateToUsersAsync } from '../lib/store/migrateToUsers'

const ADMIN_EMAIL = 'Boss@Example.com'
const USER_COLLECTIONS = ['phrases', 'practiceDays', 'listeningLinks', 'languageIslands', 'usefulLinks', 'notes', 'grammarTopics', 'hardToHearPhrases']

const phraseDoc = (id: string, normalizedWord: string, extra: Record<string, unknown> = {}) => ({ _id: id, normalizedWord, ...extra })

async function seedOldDataAsync(db: Db): Promise<void> {
  await db.collection('phrases').createIndex({ normalizedWord: 1 }, { unique: true })
  await db.collection('practiceDays').createIndex({ type: 1, date: 1 }, { unique: true })
  await db.collection('hardToHearPhrases').createIndex({ videoKey: 1, seconds: 1 })

  await db.collection('phrases').insertMany([
    phraseDoc('p1', 'fiets'),
    phraseDoc('p2', 'auto'),
    phraseDoc('p3', 'huis', { userId: 'someone-else' }),
  ] as never[])
  await db.collection('practiceDays').insertOne({ _id: 'd1', type: 'luisteren', date: '2026-09-19' } as never)
  await db.collection('listeningLinks').insertOne({ _id: 'l1', title: 'Journaal' } as never)
  await db.collection('languageIslands').insertOne({ _id: 'i1', english: 'How are you?' } as never)
  await db.collection('usefulLinks').insertOne({ _id: 'u1', title: 'NT2' } as never)
  await db.collection('notes').insertMany([{ _id: 'n1', title: 'a' }, { _id: 'n2', title: 'b' }] as never[])
  await db.collection('grammarTopics').insertOne({ _id: 'g1', title: 'a' } as never)
  await db.collection('hardToHearPhrases').insertOne({ _id: 'h1', videoKey: 'journaal', seconds: 12 } as never)
}

const indexKeys = async (db: Db, collection: string) => (await db.collection(collection).indexes()).map(index => index.key)

describe('migrateToUsersAsync', () => {
  let db: Db

  beforeAll(startMemoryMongoAsync, 120_000)
  afterAll(stopMemoryMongoAsync)

  beforeEach(async () => {
    db = await getEmptyTestDbAsync()
    await seedOldDataAsync(db)
  })

  it('creates the admin with a lowercased email and returns its id', async () => {
    const { adminId } = await migrateToUsersAsync(db, ADMIN_EMAIL)

    expect(await db.collection('users').findOne({ _id: adminId } as never)).toMatchObject({ email: 'boss@example.com', isAdmin: true })
  })

  it('gives the admin id to every document without a userId and counts them per collection', async () => {
    const { adminId, tagged } = await migrateToUsersAsync(db, ADMIN_EMAIL)

    expect(tagged).toEqual({
      phrases: 2, practiceDays: 1, listeningLinks: 1, languageIslands: 1, usefulLinks: 1, notes: 2, grammarTopics: 1, hardToHearPhrases: 1,
    })
    for (const collection of USER_COLLECTIONS) {
      const docs = await db.collection(collection).find().toArray()
      for (const doc of docs) expect(doc.userId).toBe(String(doc._id) === 'p3' ? 'someone-else' : adminId)
    }
  })

  it('drops the old indexes and creates the per-user ones', async () => {
    await migrateToUsersAsync(db, ADMIN_EMAIL)

    expect(await indexKeys(db, 'phrases')).toEqual(expect.arrayContaining([{ userId: 1, normalizedWord: 1 }]))
    expect(await indexKeys(db, 'phrases')).not.toContainEqual({ normalizedWord: 1 })
    expect(await indexKeys(db, 'practiceDays')).toEqual(expect.arrayContaining([{ userId: 1, type: 1, date: 1 }]))
    expect(await indexKeys(db, 'practiceDays')).not.toContainEqual({ type: 1, date: 1 })
    expect(await indexKeys(db, 'hardToHearPhrases')).toEqual(expect.arrayContaining([{ userId: 1, videoKey: 1, seconds: 1 }]))
    expect(await indexKeys(db, 'hardToHearPhrases')).not.toContainEqual({ videoKey: 1, seconds: 1 })
    expect(await indexKeys(db, 'users')).toEqual(expect.arrayContaining([{ email: 1 }]))
  })

  it('lets two users each have a phrase "fiets" afterwards', async () => {
    await db.collection('phrases').deleteMany({})
    await migrateToUsersAsync(db, ADMIN_EMAIL)
    const phrase = {
      word: 'fiets', normalizedWord: 'fiets', meanings: [], createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z',
    }

    await createMongoStore(async () => db, 'user-a').phrases.insertAsync(phrase)

    await expect(createMongoStore(async () => db, 'user-b').phrases.insertAsync(phrase)).resolves.toMatchObject({ word: 'fiets' })
  })

  it('a second run returns the same admin and tags nothing', async () => {
    const first = await migrateToUsersAsync(db, ADMIN_EMAIL)

    const second = await migrateToUsersAsync(db, ADMIN_EMAIL)

    expect(second.adminId).toBe(first.adminId)
    expect(Object.keys(second.tagged).sort()).toEqual([...USER_COLLECTIONS].sort())
    expect(Object.values(second.tagged).every(count => count === 0)).toBe(true)
  })
})
