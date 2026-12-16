import type { HardToHearPhrase, LanguageIsland, ListeningLink, Note, Phrase, UsefulLink } from '../../types'
import { PRACTICE_LOG_TYPES, type PracticeLogType } from '../practiceLog'
import { MARKED_FILE_KINDS, type MarkedFileKind } from '../storedData'
import type { AppStore } from './types'

export interface StoreSnapshot {
  phrases: Phrase[]
  practiceDays: Record<PracticeLogType, string[]>
  markedFiles: Record<MarkedFileKind, string[]>
  listeningLinks: ListeningLink[]
  languageIslands: LanguageIsland[]
  usefulLinks: UsefulLink[]
  notes: Note[]
  hardToHear: Record<string, HardToHearPhrase[]>
}

async function readByKeyAsync<K extends string>(keys: readonly K[], readAsync: (key: K) => Promise<string[]>): Promise<Record<K, string[]>> {
  const lists = await Promise.all(keys.map(readAsync))
  return Object.fromEntries(keys.map((key, index) => [key, lists[index]])) as Record<K, string[]>
}

export async function readStoreSnapshotAsync(store: AppStore): Promise<StoreSnapshot> {
  const [phrases, practiceDays, markedFiles, listeningLinks, languageIslands, usefulLinks, notes, hardToHear] = await Promise.all([
    store.phrases.getAllAsync(),
    readByKeyAsync(PRACTICE_LOG_TYPES, type => store.practiceLog.getDatesAsync(type)),
    readByKeyAsync(MARKED_FILE_KINDS, kind => store.markedFiles.getIdsAsync(kind)),
    store.listeningLinks.getAllAsync(),
    store.languageIslands.getAllAsync(),
    store.usefulLinks.getAllAsync(),
    store.notes.getAllAsync(),
    store.hardToHear.getAllByVideoAsync(),
  ])
  return { phrases, practiceDays, markedFiles, listeningLinks, languageIslands, usefulLinks, notes, hardToHear }
}

function sumLengths(lists: Record<string, unknown[]>): number {
  return Object.values(lists).reduce((total, list) => total + list.length, 0)
}

export function countSnapshot(snapshot: StoreSnapshot): Record<string, number> {
  return {
    phrases: snapshot.phrases.length,
    practiceDays: sumLengths(snapshot.practiceDays),
    markedFiles: sumLengths(snapshot.markedFiles),
    listeningLinks: snapshot.listeningLinks.length,
    languageIslands: snapshot.languageIslands.length,
    usefulLinks: snapshot.usefulLinks.length,
    notes: snapshot.notes.length,
    hardToHearLines: sumLengths(snapshot.hardToHear),
  }
}
