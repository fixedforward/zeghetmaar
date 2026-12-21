import { ALL_TABS } from '../config/tabs'
import type { Tab } from '../types'
import { isThemeChoice, THEME_STORAGE_KEY } from './theme'
import { isVideoSize } from './videoSize'
import type { UserPreferences } from './store/types'

export const ISLAND_PRACTICE_SIZE_OPTIONS = [5, 10, 20, 30, Infinity]
export const PICTURE_PRACTICE_SIZE_OPTIONS = [1, 3, 5, 10, Infinity]

// The per-device keys that were used before the preferences moved to the server; only read for the one-time copy.
export const LEGACY_STORAGE_KEYS = {
  theme: THEME_STORAGE_KEY,
  tabOrder: 'tab-order',
  hiddenTabs: 'tab-hidden',
  videoSize: 'luisteren-video-size',
  lastVideo: 'luisteren-last-video',
  islandPracticeSize: 'taaleilanden-practice-size',
  picturePracticeSize: 'afbeeldingen-practice-size',
} as const

// JSON can't carry Infinity, so "alle" is stored as 0.
export function toStoredPracticeSize(size: number): number {
  return size === Infinity ? 0 : size
}

export function fromStoredPracticeSize(value: number): number {
  return value === 0 ? Infinity : value
}

function parseTabs(value: unknown): Tab[] | undefined {
  if (!Array.isArray(value)) return undefined
  return [...new Set(value.filter((t): t is Tab => ALL_TABS.includes(t as Tab)))]
}

function parsePracticeSize(value: unknown, options: number[]): number | undefined {
  return value === 0 || (typeof value === 'number' && options.includes(value) && value !== Infinity) ? value as number : undefined
}

function parseLastVideo(value: unknown): UserPreferences['lastVideo'] {
  const v = value as Record<string, unknown> | null
  if (typeof v?.folderId !== 'string' || typeof v.fileId !== 'string' || typeof v.name !== 'string') return undefined
  return { folderId: v.folderId, fileId: v.fileId, name: v.name }
}

// Only known keys with good values; everything else is dropped.
export function parsePreferences(body: unknown): UserPreferences {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return {}
  const raw = body as Record<string, unknown>
  const parsed: UserPreferences = {
    theme: isThemeChoice(raw.theme) ? raw.theme : undefined,
    tabOrder: parseTabs(raw.tabOrder),
    hiddenTabs: parseTabs(raw.hiddenTabs),
    videoSize: isVideoSize(raw.videoSize) ? raw.videoSize : undefined,
    islandPracticeSize: parsePracticeSize(raw.islandPracticeSize, ISLAND_PRACTICE_SIZE_OPTIONS),
    picturePracticeSize: parsePracticeSize(raw.picturePracticeSize, PICTURE_PRACTICE_SIZE_OPTIONS),
    lastVideo: parseLastVideo(raw.lastVideo),
  }
  return Object.fromEntries(Object.entries(parsed).filter(([, value]) => value !== undefined))
}
