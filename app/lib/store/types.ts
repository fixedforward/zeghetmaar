import type { GrammarTopic, HardToHearPhrase, LanguageIsland, ListeningLink, ListeningPhrase, Note, Phrase, Tab, UsefulLink } from '../../types'
import type { LastVideo } from '../../hooks/useLastVideo'
import type { ThemeChoice } from '../theme'
import type { VideoSize } from '../videoSize'
import type { PracticeLogType } from '../practiceLog'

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

// Also used for Grammatica topics.
export interface NoteUpdate {
  title?: string
  text?: string
}

// Lines are kept per video name (see listeningVideoKey), sorted by start time.
export interface HardToHearStore {
  getAllByVideoAsync(): Promise<Record<string, HardToHearPhrase[]>>
  getForVideoAsync(videoName: string): Promise<HardToHearPhrase[]>
  // Adding a line that's already there (same text and start) changes nothing.
  addAsync(videoName: string, text: string, seconds: number, endSeconds?: number): Promise<HardToHearPhrase[]>
  deleteAsync(videoName: string, id: string): Promise<HardToHearPhrase[]>
}

export interface DriveBucket {
  email: string
  refreshToken: string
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
  // The account that owns the user folders, connected once by the admin; every Drive write uses its token.
  getDriveBucketAsync(): Promise<DriveBucket | null>
  setDriveBucketAsync(bucket: DriveBucket): Promise<void>
}

export interface UserDriveFolders {
  // The googleUsersFolder these ids were found under, so a changed folder in the config makes them be looked up again.
  usersRoot?: string
  root: string
  listening: string
  vocabulary: string
  bin: string
}

export interface UserPreferences {
  theme?: ThemeChoice
  tabOrder?: Tab[]
  hiddenTabs?: Tab[]
  videoSize?: VideoSize
  islandPracticeSize?: number
  picturePracticeSize?: number
  lastVideo?: LastVideo
}

export interface AppUser {
  id: string
  email: string
  isAdmin: boolean
  disabled?: true
  hasPassword?: true
  driveFolders?: UserDriveFolders
  preferences?: UserPreferences
  createdAt: string
}

export class UserEmailTakenError extends Error {}

export interface UsersStore {
  getByEmailAsync(email: string): Promise<AppUser | null>
  getByIdAsync(id: string): Promise<AppUser | null>
  listAsync(): Promise<AppUser[]>
  addAsync(email: string): Promise<AppUser>
  setDisabledAsync(id: string, disabled: boolean): Promise<AppUser | null>
  setPasswordHashAsync(id: string, passwordHash: string): Promise<AppUser | null>
  getPasswordHashAsync(id: string): Promise<string | null>
  setDriveFoldersAsync(id: string, folders: UserDriveFolders): Promise<AppUser | null>
  setPreferencesAsync(id: string, preferences: UserPreferences): Promise<UserPreferences | null>
  ensureAdminAsync(email: string): Promise<AppUser>
}

export interface AiUsageStore {
  // True and counts one call when the day is under the limit, else false.
  tryUseAsync(date: string, limit: number): Promise<boolean>
}

export interface UserStore {
  phrases: PhraseStore
  practiceLog: PracticeLogStore
  // Newest first.
  listeningLinks: ListStore<ListeningLink, ListeningLinkUpdate, [title: string, url: string]>
  // Newest first.
  languageIslands: ListStore<LanguageIsland, LanguageIslandUpdate, [english: string, options?: string[]]>
  // In the order they were added.
  usefulLinks: ListStore<UsefulLink, UsefulLinkUpdate, [title: string, url: string]>
  // Newest first.
  notes: ListStore<Note, NoteUpdate, [title: string, text: string]>
  // Newest first; separate from the notes.
  grammarTopics: ListStore<GrammarTopic, NoteUpdate, [title: string, text: string]>
  hardToHear: HardToHearStore
  aiUsage: AiUsageStore
}

export interface GlobalStore {
  users: UsersStore
  settings: SettingsStore
}

export type AppStore = GlobalStore & UserStore
