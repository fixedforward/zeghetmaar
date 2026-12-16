import { randomUUID } from 'crypto'
import type { AnyBulkWriteOperation, Collection, Db, Document } from 'mongodb'
import { assertValidIsoDate, type PracticeLogType } from '../practiceLog'
import { hasTag, listeningVideoKey, normalizeTags, withoutTag, type MarkedFileKind } from '../storedData'
import type { HardToHearPhrase, LanguageIsland, ListeningLink, Note, Phrase, UsefulLink } from '../../types'
import type { StoreSnapshot } from './snapshot'
import type {
  AppStore,
  HardToHearStore,
  LanguageIslandUpdate,
  ListeningLinkUpdate,
  ListStore,
  MarkedFileStore,
  NoteUpdate,
  PhraseStore,
  PracticeLogStore,
  UsefulLinkUpdate,
} from './types'

const COLLECTIONS = {
  phrases: 'phrases',
  practiceDays: 'practiceDays',
  markedFiles: 'markedFiles',
  listeningLinks: 'listeningLinks',
  languageIslands: 'languageIslands',
  usefulLinks: 'usefulLinks',
  notes: 'notes',
  hardToHearPhrases: 'hardToHearPhrases',
  counters: 'counters',
} as const

type CollectionName = (typeof COLLECTIONS)[keyof typeof COLLECTIONS]
type GetDbAsync = () => Promise<Db>
type Fields = Record<string, unknown>
type Sort = Record<string, 1 | -1>

interface ItemDoc extends Document {
  _id: string
  seq: number
}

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
  const { _id, seq: _seq, videoKey: _videoKey, ...rest } = doc
  return { id: _id, ...rest } as T
}

async function insertItemAsync<T>(db: Db, name: CollectionName, id: string, fields: Fields, extra: Fields = {}): Promise<T> {
  const seq = await nextSeqAsync(db, name)
  await itemCollection(db, name).insertOne({ _id: id, ...stripUndefined(fields), ...extra, seq })
  return { id, ...stripUndefined(fields) } as T
}

function createPhraseStore(getDbAsync: GetDbAsync): PhraseStore {
  async function getAllAsync(): Promise<Phrase[]> {
    const db = await getDbAsync()
    const docs = await itemCollection(db, COLLECTIONS.phrases).find().sort(PHRASE_ORDER).toArray()
    return docs.map(doc => toItem<Phrase>(doc))
  }

  async function findByNormalizedWordAsync(normalizedWord: string, excludeId?: string): Promise<Phrase | null> {
    const db = await getDbAsync()
    const doc = await itemCollection(db, COLLECTIONS.phrases).findOne({
      normalizedWord,
      ...(excludeId !== undefined && { _id: { $ne: excludeId } }),
    })
    return doc ? toItem<Phrase>(doc) : null
  }

  async function insertAsync(doc: Omit<Phrase, 'id'>): Promise<Phrase> {
    const db = await getDbAsync()
    return insertItemAsync<Phrase>(db, COLLECTIONS.phrases, randomUUID(), doc)
  }

  async function updateAsync(id: string, update: Partial<Omit<Phrase, 'id'>>): Promise<Phrase | null> {
    const db = await getDbAsync()
    const phrases = itemCollection(db, COLLECTIONS.phrases)
    const mongoUpdate = toUpdate(update)
    const doc = hasUpdate(mongoUpdate)
      ? await phrases.findOneAndUpdate({ _id: id }, mongoUpdate, { returnDocument: 'after' })
      : await phrases.findOne({ _id: id })
    return doc ? toItem<Phrase>(doc) : null
  }

  async function deleteAsync(id: string): Promise<Phrase | null> {
    const db = await getDbAsync()
    const doc = await itemCollection(db, COLLECTIONS.phrases).findOneAndDelete({ _id: id })
    return doc ? toItem<Phrase>(doc) : null
  }

  async function changeTagAsync(tag: string, newTagsFor: (tags: string[]) => string[]): Promise<number> {
    const db = await getDbAsync()
    const phrases = itemCollection(db, COLLECTIONS.phrases)
    const docs = await phrases.find({ tags: { $exists: true } }).toArray()
    const now = new Date().toISOString()
    const operations: AnyBulkWriteOperation<ItemDoc>[] = docs
      .filter(doc => hasTag(doc.tags, tag))
      .map(doc => {
        const tags = newTagsFor(doc.tags)
        return { updateOne: { filter: { _id: doc._id }, update: toUpdate({ tags: tags.length > 0 ? tags : undefined, updatedAt: now }) } }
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

function createPracticeLogStore(getDbAsync: GetDbAsync): PracticeLogStore {
  async function getDatesAsync(type: PracticeLogType): Promise<string[]> {
    const db = await getDbAsync()
    const docs = await db.collection(COLLECTIONS.practiceDays).find({ type }).sort({ date: 1 }).toArray()
    return docs.map(doc => doc.date as string)
  }

  async function markDateAsync(type: PracticeLogType, date: string): Promise<string[]> {
    assertValidIsoDate(date)
    const db = await getDbAsync()
    await db.collection(COLLECTIONS.practiceDays).updateOne({ type, date }, { $setOnInsert: { type, date } }, { upsert: true })
    return getDatesAsync(type)
  }

  async function unmarkDateAsync(type: PracticeLogType, date: string): Promise<string[]> {
    assertValidIsoDate(date)
    const db = await getDbAsync()
    await db.collection(COLLECTIONS.practiceDays).deleteOne({ type, date })
    return getDatesAsync(type)
  }

  return { getDatesAsync, markDateAsync, unmarkDateAsync }
}

function createMarkedFileStore(getDbAsync: GetDbAsync): MarkedFileStore {
  async function getIdsAsync(kind: MarkedFileKind): Promise<string[]> {
    const db = await getDbAsync()
    const docs = await db.collection(COLLECTIONS.markedFiles).find({ kind }).sort(OLDEST_FIRST).toArray()
    return docs.map(doc => doc.fileId as string)
  }

  async function setMarkedAsync(kind: MarkedFileKind, fileId: string, marked: boolean): Promise<string[]> {
    const db = await getDbAsync()
    const markedFiles = db.collection(COLLECTIONS.markedFiles)
    if (marked) {
      const seq = await nextSeqAsync(db, COLLECTIONS.markedFiles)
      await markedFiles.updateOne({ kind, fileId }, { $setOnInsert: { kind, fileId, seq } }, { upsert: true })
    } else {
      await markedFiles.deleteOne({ kind, fileId })
    }
    return getIdsAsync(kind)
  }

  return { getIdsAsync, setMarkedAsync }
}

function createListStore<TItem, TUpdate extends object, TAddArgs extends unknown[]>(
  getDbAsync: GetDbAsync,
  name: CollectionName,
  order: Sort,
  newItem: (...args: TAddArgs) => Fields & { id: string },
  updateFields: (update: TUpdate) => Fields = update => ({ ...update } as Fields),
): ListStore<TItem, TUpdate, TAddArgs> {
  async function getAllAsync(): Promise<TItem[]> {
    const db = await getDbAsync()
    const docs = await itemCollection(db, name).find().sort(order).toArray()
    return docs.map(doc => toItem<TItem>(doc))
  }

  return {
    getAllAsync,
    async addAsync(...args) {
      const db = await getDbAsync()
      const { id, ...fields } = newItem(...args)
      await insertItemAsync(db, name, id, fields)
      return getAllAsync()
    },
    async updateAsync(id, update) {
      const db = await getDbAsync()
      const mongoUpdate = toUpdate(updateFields(update))
      if (hasUpdate(mongoUpdate)) await itemCollection(db, name).updateOne({ _id: id }, mongoUpdate)
      return getAllAsync()
    },
    async deleteAsync(id) {
      const db = await getDbAsync()
      await itemCollection(db, name).deleteOne({ _id: id })
      return getAllAsync()
    },
  }
}

function createHardToHearStore(getDbAsync: GetDbAsync): HardToHearStore {
  async function getForVideoAsync(videoName: string): Promise<HardToHearPhrase[]> {
    const db = await getDbAsync()
    const docs = await itemCollection(db, COLLECTIONS.hardToHearPhrases)
      .find({ videoKey: listeningVideoKey(videoName) })
      .sort(HARD_TO_HEAR_ORDER)
      .toArray()
    return docs.map(doc => toItem<HardToHearPhrase>(doc))
  }

  async function getAllByVideoAsync(): Promise<Record<string, HardToHearPhrase[]>> {
    const db = await getDbAsync()
    const docs = await itemCollection(db, COLLECTIONS.hardToHearPhrases).find().sort(HARD_TO_HEAR_ORDER).toArray()
    const byVideo: Record<string, HardToHearPhrase[]> = {}
    for (const doc of docs) (byVideo[doc.videoKey] ??= []).push(toItem<HardToHearPhrase>(doc))
    return byVideo
  }

  async function addAsync(videoName: string, text: string, seconds: number, endSeconds?: number): Promise<HardToHearPhrase[]> {
    const db = await getDbAsync()
    const videoKey = listeningVideoKey(videoName)
    const existing = await itemCollection(db, COLLECTIONS.hardToHearPhrases).findOne({ videoKey, text, seconds })
    if (!existing) {
      await insertItemAsync(
        db,
        COLLECTIONS.hardToHearPhrases,
        randomUUID(),
        { text, seconds, endSeconds, createdAt: new Date().toISOString() },
        { videoKey },
      )
    }
    return getForVideoAsync(videoName)
  }

  async function deleteAsync(videoName: string, id: string): Promise<HardToHearPhrase[]> {
    const db = await getDbAsync()
    await itemCollection(db, COLLECTIONS.hardToHearPhrases).deleteOne({ _id: id, videoKey: listeningVideoKey(videoName) })
    return getForVideoAsync(videoName)
  }

  return { getAllByVideoAsync, getForVideoAsync, addAsync, deleteAsync }
}

export function createMongoStore(getDbAsync: GetDbAsync): AppStore {
  const now = () => new Date().toISOString()

  return {
    phrases: createPhraseStore(getDbAsync),
    practiceLog: createPracticeLogStore(getDbAsync),
    markedFiles: createMarkedFileStore(getDbAsync),
    listeningLinks: createListStore<ListeningLink, ListeningLinkUpdate, [title: string, url: string]>(
      getDbAsync,
      COLLECTIONS.listeningLinks,
      NEWEST_FIRST,
      (title, url) => ({ id: randomUUID(), title, url, createdAt: now() }),
      update => ({ ...update, ...(update.positionSeconds === null && { positionSeconds: undefined }) }),
    ),
    languageIslands: createListStore<LanguageIsland, LanguageIslandUpdate, [english: string]>(
      getDbAsync,
      COLLECTIONS.languageIslands,
      NEWEST_FIRST,
      english => ({ id: randomUUID(), english, options: [], createdAt: now() }),
    ),
    usefulLinks: createListStore<UsefulLink, UsefulLinkUpdate, [title: string, url: string]>(
      getDbAsync,
      COLLECTIONS.usefulLinks,
      OLDEST_FIRST,
      (title, url) => ({ id: randomUUID(), title, url, createdAt: now() }),
    ),
    notes: createListStore<Note, NoteUpdate, [title: string, text: string]>(
      getDbAsync,
      COLLECTIONS.notes,
      NEWEST_FIRST,
      (title, text) => {
        const createdAt = now()
        return { id: randomUUID(), title, text, createdAt, updatedAt: createdAt }
      },
      update => ({ ...update, updatedAt: now() }),
    ),
    hardToHear: createHardToHearStore(getDbAsync),
  }
}

export async function ensureMongoIndexesAsync(db: Db): Promise<void> {
  await db.collection(COLLECTIONS.phrases).createIndex({ normalizedWord: 1 }, { unique: true })
  await db.collection(COLLECTIONS.markedFiles).createIndex({ kind: 1, fileId: 1 }, { unique: true })
  await db.collection(COLLECTIONS.practiceDays).createIndex({ type: 1, date: 1 }, { unique: true })
  await db.collection(COLLECTIONS.hardToHearPhrases).createIndex({ videoKey: 1, seconds: 1 })
}

interface Replacement {
  filter: Fields
  replacement: Fields
}

async function replaceAllAsync(db: Db, name: CollectionName, replacements: Replacement[], highestSeq?: number): Promise<void> {
  if (replacements.length > 0) {
    await db.collection(name).bulkWrite(
      replacements.map(({ filter, replacement }) => ({ replaceOne: { filter, replacement, upsert: true } })),
    )
  }
  if (highestSeq !== undefined && highestSeq > 0) {
    // Later adds must land after the copied items.
    await db
      .collection<{ _id: string; seq: number }>(COLLECTIONS.counters)
      .updateOne({ _id: name }, { $max: { seq: highestSeq } }, { upsert: true })
  }
}

function itemReplacement(item: { id: string }, seq: number, extra: Fields = {}): Replacement {
  const { id, ...fields } = item
  return { filter: { _id: id }, replacement: { ...stripUndefined(fields), ...extra, seq } }
}

async function importItemsAsync(db: Db, name: CollectionName, items: { id: string }[], seqFor: (index: number) => number): Promise<void> {
  const replacements = items.map((item, index) => itemReplacement(item, seqFor(index)))
  await replaceAllAsync(db, name, replacements, items.length)
}

async function importMarkedFilesAsync(db: Db, markedFiles: StoreSnapshot['markedFiles']): Promise<void> {
  let seq = 0
  const replacements = Object.entries(markedFiles).flatMap(([kind, fileIds]) =>
    fileIds.map(fileId => ({ filter: { kind, fileId }, replacement: { kind, fileId, seq: ++seq } })),
  )
  await replaceAllAsync(db, COLLECTIONS.markedFiles, replacements, seq)
}

async function importPracticeDaysAsync(db: Db, practiceDays: StoreSnapshot['practiceDays']): Promise<void> {
  const replacements = Object.entries(practiceDays).flatMap(([type, dates]) =>
    dates.map(date => ({ filter: { type, date }, replacement: { type, date } })),
  )
  await replaceAllAsync(db, COLLECTIONS.practiceDays, replacements)
}

async function importHardToHearAsync(db: Db, hardToHear: StoreSnapshot['hardToHear']): Promise<void> {
  let seq = 0
  const replacements = Object.entries(hardToHear).flatMap(([videoKey, lines]) =>
    lines.map(line => itemReplacement(line, ++seq, { videoKey })),
  )
  await replaceAllAsync(db, COLLECTIONS.hardToHearPhrases, replacements, seq)
}

export async function importSnapshotAsync(db: Db, snapshot: StoreSnapshot): Promise<void> {
  const newestFirstSeq = (length: number) => (index: number) => length - index
  const oldestFirstSeq = (index: number) => index + 1

  await importItemsAsync(db, COLLECTIONS.phrases, snapshot.phrases, oldestFirstSeq)
  await importItemsAsync(db, COLLECTIONS.listeningLinks, snapshot.listeningLinks, newestFirstSeq(snapshot.listeningLinks.length))
  await importItemsAsync(db, COLLECTIONS.languageIslands, snapshot.languageIslands, newestFirstSeq(snapshot.languageIslands.length))
  await importItemsAsync(db, COLLECTIONS.notes, snapshot.notes, newestFirstSeq(snapshot.notes.length))
  await importItemsAsync(db, COLLECTIONS.usefulLinks, snapshot.usefulLinks, oldestFirstSeq)
  await importMarkedFilesAsync(db, snapshot.markedFiles)
  await importPracticeDaysAsync(db, snapshot.practiceDays)
  await importHardToHearAsync(db, snapshot.hardToHear)
}
