import { randomUUID } from 'crypto'
import { MongoServerError, type AnyBulkWriteOperation, type Collection, type Db, type Document } from 'mongodb'
import { assertValidIsoDate, type PracticeLogType } from '../practiceLog'
import { hasTag, listeningVideoKey, normalizeTags, withoutTag } from '../storedData'
import type { GrammarTopic, HardToHearPhrase, LanguageIsland, ListeningLink, Note, Phrase, UsefulLink } from '../../types'
import {
  UserEmailTakenError,
  type GlobalStore,
  type AppUser,
  type BedrockSettings,
  type DriveBucket,
  type HardToHearStore,
  type LanguageIslandUpdate,
  type ListeningLinkUpdate,
  type ListStore,
  type NoteUpdate,
  type PhraseStore,
  type PracticeLogStore,
  type SettingsStore,
  type UsefulLinkUpdate,
  type UserDriveFolders,
  type UserPreferences,
  type UsersStore,
  type UserStore,
} from './types'

const COLLECTIONS = {
  phrases: 'phrases',
  practiceDays: 'practiceDays',
  listeningLinks: 'listeningLinks',
  languageIslands: 'languageIslands',
  usefulLinks: 'usefulLinks',
  notes: 'notes',
  grammarTopics: 'grammarTopics',
  hardToHearPhrases: 'hardToHearPhrases',
  aiUsage: 'aiUsage',
  counters: 'counters',
  settings: 'settings',
  users: 'users',
} as const

type CollectionName = (typeof COLLECTIONS)[keyof typeof COLLECTIONS]
type GetDbAsync = () => Promise<Db>
type ScopeAsync = () => Promise<{ db: Db; userId: string }>
type Fields = Record<string, unknown>
type Sort = Record<string, 1 | -1>

interface ItemDoc extends Document {
  _id: string
  seq: number
}

export const USER_COLLECTIONS = [
  COLLECTIONS.phrases,
  COLLECTIONS.practiceDays,
  COLLECTIONS.listeningLinks,
  COLLECTIONS.languageIslands,
  COLLECTIONS.usefulLinks,
  COLLECTIONS.notes,
  COLLECTIONS.grammarTopics,
  COLLECTIONS.hardToHearPhrases,
] as const

const PHRASE_ORDER: Sort = { updatedAt: -1, seq: 1 }
const NEWEST_FIRST: Sort = { seq: -1 }
const OLDEST_FIRST: Sort = { seq: 1 }
const HARD_TO_HEAR_ORDER: Sort = { seconds: 1, seq: 1 }

function itemCollection(db: Db, name: CollectionName): Collection<ItemDoc> {
  return db.collection<ItemDoc>(name)
}

async function nextSeqAsync(db: Db, collectionName: CollectionName): Promise<number> {
  const counter = await db.collection<{ _id: string; seq: number }>(COLLECTIONS.counters).findOneAndUpdate(
    { _id: collectionName },
    { $inc: { seq: 1 } },
    { upsert: true, returnDocument: 'after' }
  )
  return counter!.seq
}

function stripUndefined(fields: Fields): Fields {
  return Object.fromEntries(Object.entries(fields).filter(([, value]) => value !== undefined))
}

// A field set to undefined is removed, like JSON.stringify drops it on Drive.
function toUpdate(fields: Fields): { $set?: Fields; $unset?: Record<string, ''> } {
  const unset = Object.keys(fields).filter(key => fields[key] === undefined)
  const set = stripUndefined(fields)
  return {
    ...(Object.keys(set).length > 0 && { $set: set }),
    ...(unset.length > 0 && { $unset: Object.fromEntries(unset.map(key => [key, ''])) }),
  }
}

function hasUpdate(update: ReturnType<typeof toUpdate>): boolean {
  return update.$set !== undefined || update.$unset !== undefined
}

function toItem<T>(doc: ItemDoc): T {
  const { _id, seq: _seq, userId: _userId, videoKey: _videoKey, ...rest } = doc
  return { id: _id, ...rest } as T
}

async function insertItemAsync<T>(
  { db, userId }: { db: Db; userId: string },
  name: CollectionName,
  id: string,
  fields: Fields,
  extra: Fields = {},
): Promise<T> {
  const seq = await nextSeqAsync(db, name)
  await itemCollection(db, name).insertOne({ _id: id, ...stripUndefined(fields), ...extra, userId, seq })
  return { id, ...stripUndefined(fields) } as T
}

function createPhraseStore(scopeAsync: ScopeAsync): PhraseStore {
  async function getAllAsync(): Promise<Phrase[]> {
    const { db, userId } = await scopeAsync()
    const docs = await itemCollection(db, COLLECTIONS.phrases).find({ userId }).sort(PHRASE_ORDER).toArray()
    return docs.map(doc => toItem<Phrase>(doc))
  }

  async function findByNormalizedWordAsync(normalizedWord: string, excludeId?: string): Promise<Phrase | null> {
    const { db, userId } = await scopeAsync()
    const doc = await itemCollection(db, COLLECTIONS.phrases).findOne({
      userId,
      normalizedWord,
      ...(excludeId !== undefined && { _id: { $ne: excludeId } }),
    })
    return doc ? toItem<Phrase>(doc) : null
  }

  async function insertAsync(doc: Omit<Phrase, 'id'>): Promise<Phrase> {
    return insertItemAsync<Phrase>(await scopeAsync(), COLLECTIONS.phrases, randomUUID(), doc)
  }

  async function updateAsync(id: string, update: Partial<Omit<Phrase, 'id'>>): Promise<Phrase | null> {
    const { db, userId } = await scopeAsync()
    const phrases = itemCollection(db, COLLECTIONS.phrases)
    const mongoUpdate = toUpdate(update)
    const doc = hasUpdate(mongoUpdate)
      ? await phrases.findOneAndUpdate({ _id: id, userId }, mongoUpdate, { returnDocument: 'after' })
      : await phrases.findOne({ _id: id, userId })
    return doc ? toItem<Phrase>(doc) : null
  }

  async function deleteAsync(id: string): Promise<Phrase | null> {
    const { db, userId } = await scopeAsync()
    const doc = await itemCollection(db, COLLECTIONS.phrases).findOneAndDelete({ _id: id, userId })
    return doc ? toItem<Phrase>(doc) : null
  }

  async function changeTagAsync(tag: string, newTagsFor: (tags: string[]) => string[]): Promise<number> {
    const { db, userId } = await scopeAsync()
    const phrases = itemCollection(db, COLLECTIONS.phrases)
    const docs = await phrases.find({ userId, tags: { $exists: true } }).toArray()
    const now = new Date().toISOString()
    const operations: AnyBulkWriteOperation<ItemDoc>[] = docs
      .filter(doc => hasTag(doc.tags, tag))
      .map(doc => {
        const tags = newTagsFor(doc.tags)
        return { updateOne: { filter: { _id: doc._id, userId }, update: toUpdate({ tags: tags.length > 0 ? tags : undefined, updatedAt: now }) } }
      })
    if (operations.length > 0) await phrases.bulkWrite(operations)
    return operations.length
  }

  return {
    getAllAsync,
    findByNormalizedWordAsync,
    insertAsync,
    updateAsync,
    deleteAsync,
    renameTagAsync: (oldTag, newTag) =>
      changeTagAsync(oldTag, tags => normalizeTags([...withoutTag(tags, oldTag), newTag.trim()])),
    deleteTagAsync: tag => changeTagAsync(tag, tags => withoutTag(tags, tag)),
  }
}

function createPracticeLogStore(scopeAsync: ScopeAsync): PracticeLogStore {
  async function getDatesAsync(type: PracticeLogType): Promise<string[]> {
    const { db, userId } = await scopeAsync()
    const docs = await db.collection(COLLECTIONS.practiceDays).find({ userId, type }).sort({ date: 1 }).toArray()
    return docs.map(doc => doc.date as string)
  }

  async function markDateAsync(type: PracticeLogType, date: string): Promise<string[]> {
    assertValidIsoDate(date)
    const { db, userId } = await scopeAsync()
    await db.collection(COLLECTIONS.practiceDays).updateOne({ userId, type, date }, { $setOnInsert: { userId, type, date } }, { upsert: true })
    return getDatesAsync(type)
  }

  async function unmarkDateAsync(type: PracticeLogType, date: string): Promise<string[]> {
    assertValidIsoDate(date)
    const { db, userId } = await scopeAsync()
    await db.collection(COLLECTIONS.practiceDays).deleteOne({ userId, type, date })
    return getDatesAsync(type)
  }

  return { getDatesAsync, markDateAsync, unmarkDateAsync }
}

function createListStore<TItem, TUpdate extends object, TAddArgs extends unknown[]>(
  scopeAsync: ScopeAsync,
  name: CollectionName,
  order: Sort,
  newItem: (...args: TAddArgs) => Fields & { id: string },
  updateFields: (update: TUpdate) => Fields = update => ({ ...update } as Fields),
): ListStore<TItem, TUpdate, TAddArgs> {
  async function getAllAsync(): Promise<TItem[]> {
    const scope = await scopeAsync()
    const docs = await itemCollection(scope.db, name).find({ userId: scope.userId }).sort(order).toArray()
    return docs.map(doc => toItem<TItem>(doc))
  }

  return {
    getAllAsync,
    async addAsync(...args) {
      const scope = await scopeAsync()
      const { id, ...fields } = newItem(...args)
      await insertItemAsync(scope, name, id, fields)
      return getAllAsync()
    },
    async updateAsync(id, update) {
      const scope = await scopeAsync()
      const mongoUpdate = toUpdate(updateFields(update))
      if (hasUpdate(mongoUpdate)) await itemCollection(scope.db, name).updateOne({ _id: id, userId: scope.userId }, mongoUpdate)
      return getAllAsync()
    },
    async deleteAsync(id) {
      const scope = await scopeAsync()
      await itemCollection(scope.db, name).deleteOne({ _id: id, userId: scope.userId })
      return getAllAsync()
    },
  }
}

function createHardToHearStore(scopeAsync: ScopeAsync): HardToHearStore {
  async function getForVideoAsync(videoName: string): Promise<HardToHearPhrase[]> {
    const { db, userId } = await scopeAsync()
    const docs = await itemCollection(db, COLLECTIONS.hardToHearPhrases)
      .find({ userId, videoKey: listeningVideoKey(videoName) })
      .sort(HARD_TO_HEAR_ORDER)
      .toArray()
    return docs.map(doc => toItem<HardToHearPhrase>(doc))
  }

  async function getAllByVideoAsync(): Promise<Record<string, HardToHearPhrase[]>> {
    const { db, userId } = await scopeAsync()
    const docs = await itemCollection(db, COLLECTIONS.hardToHearPhrases).find({ userId }).sort(HARD_TO_HEAR_ORDER).toArray()
    const byVideo: Record<string, HardToHearPhrase[]> = {}
    for (const doc of docs) (byVideo[doc.videoKey] ??= []).push(toItem<HardToHearPhrase>(doc))
    return byVideo
  }

  async function addAsync(videoName: string, text: string, seconds: number, endSeconds?: number): Promise<HardToHearPhrase[]> {
    const scope = await scopeAsync()
    const { db, userId } = scope
    const videoKey = listeningVideoKey(videoName)
    const existing = await itemCollection(db, COLLECTIONS.hardToHearPhrases).findOne({ userId, videoKey, text, seconds })
    if (!existing) {
      await insertItemAsync(
        scope,
        COLLECTIONS.hardToHearPhrases,
        randomUUID(),
        { text, seconds, endSeconds, createdAt: new Date().toISOString() },
        { videoKey },
      )
    }
    return getForVideoAsync(videoName)
  }

  async function deleteAsync(videoName: string, id: string): Promise<HardToHearPhrase[]> {
    const { db, userId } = await scopeAsync()
    await itemCollection(db, COLLECTIONS.hardToHearPhrases).deleteOne({ _id: id, userId, videoKey: listeningVideoKey(videoName) })
    return getForVideoAsync(videoName)
  }

  return { getAllByVideoAsync, getForVideoAsync, addAsync, deleteAsync }
}

const BEDROCK_SETTINGS_ID = 'bedrock'
const DRIVE_BUCKET_ID = 'driveBucket'

function createSettingsStore(getDbAsync: GetDbAsync): SettingsStore {
  const settingsAsync = async () => (await getDbAsync()).collection<{ _id: string } & BedrockSettings>(COLLECTIONS.settings)

  const driveBucketAsync = async () => (await getDbAsync()).collection<{ _id: string } & DriveBucket>(COLLECTIONS.settings)

  async function getBedrockAsync(): Promise<BedrockSettings | null> {
    const doc = await (await settingsAsync()).findOne({ _id: BEDROCK_SETTINGS_ID })
    return doc ? { apiKey: doc.apiKey, region: doc.region } : null
  }

  async function setBedrockAsync({ apiKey, region }: BedrockSettings): Promise<void> {
    await (await settingsAsync()).replaceOne({ _id: BEDROCK_SETTINGS_ID }, { apiKey, region }, { upsert: true })
  }

  async function clearBedrockAsync(): Promise<void> {
    await (await settingsAsync()).deleteOne({ _id: BEDROCK_SETTINGS_ID })
  }

  async function getDriveBucketAsync(): Promise<DriveBucket | null> {
    const doc = await (await driveBucketAsync()).findOne({ _id: DRIVE_BUCKET_ID })
    return doc ? { email: doc.email, refreshToken: doc.refreshToken } : null
  }

  async function setDriveBucketAsync({ email, refreshToken }: DriveBucket): Promise<void> {
    await (await driveBucketAsync()).replaceOne({ _id: DRIVE_BUCKET_ID }, { email, refreshToken }, { upsert: true })
  }

  return {
    getBedrockAsync, setBedrockAsync, clearBedrockAsync,
    getDriveBucketAsync, setDriveBucketAsync,
  }
}

interface UserDoc extends Document {
  _id: string
  email: string
  isAdmin: boolean
  createdAt: string
  disabled?: true
  passwordHash?: string
  driveFolders?: UserDriveFolders
  preferences?: UserPreferences
}

function toUser(doc: UserDoc): AppUser {
  const { _id, passwordHash, ...rest } = doc
  return { id: _id, ...rest, ...(passwordHash ? { hasPassword: true as const } : {}) }
}

const normalizeEmail = (email: string) => email.trim().toLowerCase()

function createUsersStore(getDbAsync: GetDbAsync, now: () => string): UsersStore {
  const usersAsync = async () => (await getDbAsync()).collection<UserDoc>(COLLECTIONS.users)

  async function findByEmailAsync(email: string): Promise<AppUser | null> {
    const doc = await (await usersAsync()).findOne({ email: normalizeEmail(email) })
    return doc ? toUser(doc) : null
  }

  async function updateAsync(id: string, fields: Fields): Promise<AppUser | null> {
    const users = await usersAsync()
    const update = toUpdate(fields)
    const doc = hasUpdate(update)
      ? await users.findOneAndUpdate({ _id: id }, update, { returnDocument: 'after' })
      : await users.findOne({ _id: id })
    return doc ? toUser(doc) : null
  }

  async function insertAsync(email: string, isAdmin: boolean): Promise<AppUser> {
    const doc: UserDoc = { _id: randomUUID(), email: normalizeEmail(email), isAdmin, createdAt: now() }
    try {
      await (await usersAsync()).insertOne(doc)
    } catch (error) {
      if ((error as { code?: number }).code === 11000) throw new UserEmailTakenError(`Email already in use: ${doc.email}`)
      throw error
    }
    return toUser(doc)
  }

  return {
    getByEmailAsync: findByEmailAsync,
    async getByIdAsync(id) {
      const doc = await (await usersAsync()).findOne({ _id: id })
      return doc ? toUser(doc) : null
    },
    async listAsync() {
      const docs = await (await usersAsync()).find().sort({ email: 1 }).toArray()
      return docs.map(toUser)
    },
    addAsync: email => insertAsync(email, false),
    setDisabledAsync: (id, disabled) => updateAsync(id, { disabled: disabled ? true : undefined }),
    setPasswordHashAsync: (id, passwordHash) => updateAsync(id, { passwordHash }),
    async getPasswordHashAsync(id) {
      const doc = await (await usersAsync()).findOne({ _id: id })
      return doc?.passwordHash ?? null
    },
    setDriveFoldersAsync: (id, folders) => updateAsync(id, { driveFolders: folders }),
    async setPreferencesAsync(id, preferences) {
      const fields = Object.fromEntries(Object.entries(preferences).map(([key, value]) => [`preferences.${key}`, value]))
      const user = await updateAsync(id, fields)
      return user ? user.preferences ?? {} : null
    },
    async ensureAdminAsync(email) {
      const existing = await findByEmailAsync(email)
      if (!existing) return insertAsync(email, true)
      return (await updateAsync(existing.id, { isAdmin: true }))!
    },
  }
}

export function createGlobalMongoStore(getDbAsync: GetDbAsync): GlobalStore {
  return {
    settings: createSettingsStore(getDbAsync),
    users: createUsersStore(getDbAsync, () => new Date().toISOString()),
  }
}

export function createMongoStore(getDbAsync: GetDbAsync, userId: string): UserStore {
  const scopeAsync: ScopeAsync = async () => ({ db: await getDbAsync(), userId })
  const now = () => new Date().toISOString()
  const newTitleTextItem = (title: string, text: string) => {
    const createdAt = now()
    return { id: randomUUID(), title, text, createdAt, updatedAt: createdAt }
  }
  const withUpdatedAt = (update: NoteUpdate): Fields => ({ ...update, updatedAt: now() })

  return {
    phrases: createPhraseStore(scopeAsync),
    practiceLog: createPracticeLogStore(scopeAsync),
    listeningLinks: createListStore<ListeningLink, ListeningLinkUpdate, [title: string, url: string]>(
      scopeAsync,
      COLLECTIONS.listeningLinks,
      NEWEST_FIRST,
      (title, url) => ({ id: randomUUID(), title, url, createdAt: now() }),
      update => ({ ...update, ...(update.positionSeconds === null && { positionSeconds: undefined }) }),
    ),
    languageIslands: createListStore<LanguageIsland, LanguageIslandUpdate, [english: string, options?: string[]]>(
      scopeAsync,
      COLLECTIONS.languageIslands,
      NEWEST_FIRST,
      (english, options = []) => ({ id: randomUUID(), english, options, createdAt: now() }),
    ),
    usefulLinks: createListStore<UsefulLink, UsefulLinkUpdate, [title: string, url: string]>(
      scopeAsync,
      COLLECTIONS.usefulLinks,
      OLDEST_FIRST,
      (title, url) => ({ id: randomUUID(), title, url, createdAt: now() }),
    ),
    notes: createListStore<Note, NoteUpdate, [title: string, text: string]>(
      scopeAsync, COLLECTIONS.notes, NEWEST_FIRST, newTitleTextItem, withUpdatedAt,
    ),
    grammarTopics: createListStore<GrammarTopic, NoteUpdate, [title: string, text: string]>(
      scopeAsync, COLLECTIONS.grammarTopics, NEWEST_FIRST, newTitleTextItem, withUpdatedAt,
    ),
    hardToHear: createHardToHearStore(scopeAsync),
    aiUsage: {
      tryUseAsync: async (date, limit) => {
        const { db, userId } = await scopeAsync()
        try {
          await db.collection(COLLECTIONS.aiUsage).updateOne({ userId, date, count: { $lt: limit } }, { $inc: { count: 1 } }, { upsert: true })
          return true
        } catch (err) {
          if (err instanceof MongoServerError && err.code === 11000) return false
          throw err
        }
      },
    },
  }
}

export async function ensureMongoIndexesAsync(db: Db): Promise<void> {
  await db.collection(COLLECTIONS.phrases).createIndex({ userId: 1, normalizedWord: 1 }, { unique: true })
  await db.collection(COLLECTIONS.practiceDays).createIndex({ userId: 1, type: 1, date: 1 }, { unique: true })
  await db.collection(COLLECTIONS.hardToHearPhrases).createIndex({ userId: 1, videoKey: 1, seconds: 1 })
  await db.collection(COLLECTIONS.aiUsage).createIndex({ userId: 1, date: 1 }, { unique: true })
  await db.collection(COLLECTIONS.users).createIndex({ email: 1 }, { unique: true })
}
