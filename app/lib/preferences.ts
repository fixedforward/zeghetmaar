import type { UserPreferences } from './store/types'

export function parsePreferences(body: unknown): UserPreferences {
  throw new Error('Not implemented')
}

export function toStoredPracticeSize(size: number): number {
  throw new Error('Not implemented')
}

export function fromStoredPracticeSize(value: number): number {
  throw new Error('Not implemented')
}
