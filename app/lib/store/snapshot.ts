import type { HardToHearPhrase, LanguageIsland, ListeningLink, Note, Phrase, UsefulLink } from '../../types'
import type { PracticeLogType } from '../practiceLog'
import type { MarkedFileKind } from '../storedData'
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

export async function readStoreSnapshotAsync(store: AppStore): Promise<StoreSnapshot> {
  throw new Error('Not implemented')
}

export function countSnapshot(snapshot: StoreSnapshot): Record<string, number> {
  throw new Error('Not implemented')
}
