import type { HardToHearPhrase, LanguageIsland, ListeningLink, ListeningPhrase, Note, Phrase, UsefulLink } from '../../types'
import type { PracticeLogType } from '../practiceLog'
import type { MarkedFileKind } from '../storedData'

export interface PhraseStore {
  // Newest updatedAt first.
  getAllAsync(): Promise<Phrase[]>
  findByNormalizedWordAsync(normalizedWord: string, excludeId?: string): Promise<Phrase | null>
  insertAsync(doc: Omit<Phrase, 'id'>): Promise<Phrase>
  updateAsync(id: string, update: Partial<Omit<Phrase, 'id'>>): Promise<Phrase | null>
  deleteAsync(id: string): Promise<Phrase | null>
  // Both return how many phrases had the tag.
  renameTagAsync(oldTag: string, newTag: string): Promise<number>
  deleteTagAsync(tag: string): Promise<number>
}

// Each method returns every practiced date of that type, sorted.
export interface PracticeLogStore {
  getDatesAsync(type: PracticeLogType): Promise<string[]>
  markDateAsync(type: PracticeLogType, date: string): Promise<string[]>
  unmarkDateAsync(type: PracticeLogType, date: string): Promise<string[]>
}

export interface MarkedFileStore {
  getIdsAsync(kind: MarkedFileKind): Promise<string[]>
  setMarkedAsync(kind: MarkedFileKind, fileId: string, marked: boolean): Promise<string[]>
}

// Every method returns the whole list after the change, in the list's own order.
export interface ListStore<TItem, TUpdate, TAddArgs extends unknown[]> {
  getAllAsync(): Promise<TItem[]>
  addAsync(...args: TAddArgs): Promise<TItem[]>
  updateAsync(id: string, update: TUpdate): Promise<TItem[]>
  deleteAsync(id: string): Promise<TItem[]>
}

// Only the fields present change. A null position clears it.
export interface ListeningLinkUpdate {
  positionSeconds?: number | null
  phrases?: ListeningPhrase[]
}

export interface LanguageIslandUpdate {
  english?: string
  options?: string[]
}

export interface UsefulLinkUpdate {
  title?: string
  url?: string
}

export interface NoteUpdate {
  title?: string
  text?: string
  hiddenInGrammar?: boolean
}

// Lines are kept per video name (see listeningVideoKey), sorted by start time.
export interface HardToHearStore {
  getAllByVideoAsync(): Promise<Record<string, HardToHearPhrase[]>>
  getForVideoAsync(videoName: string): Promise<HardToHearPhrase[]>
  // Adding a line that's already there (same text and start) changes nothing.
  addAsync(videoName: string, text: string, seconds: number, endSeconds?: number): Promise<HardToHearPhrase[]>
  deleteAsync(videoName: string, id: string): Promise<HardToHearPhrase[]>
}

export interface BedrockSettings {
  apiKey: string
  region: string
}

// App settings saved from Instellingen.
export interface SettingsStore {
  getBedrockAsync(): Promise<BedrockSettings | null>
  setBedrockAsync(settings: BedrockSettings): Promise<void>
  clearBedrockAsync(): Promise<void>
  // From my last Google login, to write to my Drive as me: the service account has no storage.
  getGoogleRefreshTokenAsync(email: string): Promise<string | null>
  setGoogleRefreshTokenAsync(email: string, refreshToken: string): Promise<void>
}

export interface AppStore {
  phrases: PhraseStore
  practiceLog: PracticeLogStore
  markedFiles: MarkedFileStore
  // Newest first.
  listeningLinks: ListStore<ListeningLink, ListeningLinkUpdate, [title: string, url: string]>
  // Newest first.
  languageIslands: ListStore<LanguageIsland, LanguageIslandUpdate, [english: string, options?: string[]]>
  // In the order they were added.
  usefulLinks: ListStore<UsefulLink, UsefulLinkUpdate, [title: string, url: string]>
  // Newest first.
  notes: ListStore<Note, NoteUpdate, [title: string, text: string]>
  hardToHear: HardToHearStore
  settings: SettingsStore
}
