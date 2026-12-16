import type { Phrase, WordEntry, Meaning, ListeningPhrase } from '../types'

export function toApiEntry(doc: Phrase): WordEntry {
  return {
    id: doc.id,
    word: doc.word,
    meanings: doc.meanings,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
    ...(doc.tags !== undefined && doc.tags.length > 0 && { tags: doc.tags }),
    ...(doc.beheersing !== undefined && { beheersing: doc.beheersing }),
    ...(doc.lastPracticedAt !== undefined && { lastPracticedAt: doc.lastPracticedAt }),
    ...(doc.isFavorite !== undefined && { isFavorite: doc.isFavorite }),
    ...(doc.picture !== undefined && { picture: doc.picture }),
  }
}

export function normalizeWord(word: string): string {
  return word.trim().toLowerCase()
}

export function normalizeTags(tags: string[]): string[] {
  const seen = new Set<string>()
  const result: string[] = []
  for (const tag of tags) {
    const trimmed = tag.trim()
    if (!trimmed) continue
    const key = trimmed.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    result.push(trimmed)
  }
  return result
}

export function hasTag(tags: string[] | undefined, tag: string): boolean {
  const key = tag.trim().toLowerCase()
  return tags?.some(t => t.toLowerCase() === key) ?? false
}

export function withoutTag(tags: string[], tag: string): string[] {
  const key = tag.trim().toLowerCase()
  return tags.filter(t => t.toLowerCase() !== key)
}

// Validates/cleans a raw `meanings` payload from a request body: must be a
// non-empty array of { translation, examples }, each translation non-blank.
// Returns null if the shape is invalid so the caller can reject the request.
export function normalizeMeanings(raw: unknown): Meaning[] | null {
  if (!Array.isArray(raw) || raw.length === 0) return null
  const result: Meaning[] = []
  for (const item of raw) {
    if (typeof item !== 'object' || item === null) return null
    const { translation, examples } = item as { translation?: unknown; examples?: unknown }
    if (typeof translation !== 'string' || !translation.trim()) return null
    const rawExamples = Array.isArray(examples) ? examples : []
    const cleanExamples = [...new Set(
      rawExamples.filter((e): e is string => typeof e === 'string').map(e => e.trim()).filter(Boolean)
    )]
    result.push({ translation: translation.trim(), examples: cleanExamples })
  }
  return result
}

export function isValidObjectId(id: string): boolean {
  return typeof id === 'string' && id.length > 0
}

export function isListeningPhrase(x: unknown): x is ListeningPhrase {
  const p = x as Partial<ListeningPhrase> | null
  return !!p && typeof p.id === 'string' && typeof p.text === 'string' && typeof p.imported === 'boolean' &&
    (p.seconds === undefined || (Number.isInteger(p.seconds) && p.seconds >= 0))
}

// "Het Journaal 12 mei" → "hetjournaal12mei".
export function listeningVideoKey(videoName: string): string {
  return videoName.toLowerCase().replace(/\s+/g, '')
}

// Which Drive files the user ticked off: quiz files marked as prepared, articles marked as read.
export const MARKED_FILE_KINDS = ['quiz', 'articles'] as const
export type MarkedFileKind = (typeof MARKED_FILE_KINDS)[number]

export function isMarkedFileKind(value: string): value is MarkedFileKind {
  return (MARKED_FILE_KINDS as readonly string[]).includes(value)
}
