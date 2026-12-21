import type { Note } from '../types'

// The title, or the note's first line when it has no title.
export function noteHeading(note: Note): string {
  return note.title || note.text.split('\n')[0]
}

export function filterNotes(notes: Note[], query: string): Note[] {
  const q = query.trim().toLowerCase()
  if (!q) return notes
  return notes.filter(n => n.title.toLowerCase().includes(q) || n.text.toLowerCase().includes(q))
}

// A title like "Hypothetische situaties, wensen en spijt" is split into its parts, so each can be
// practiced on its own. Only a title with a comma is split, so "De en het" stays one topic.
export function noteSubtopics(note: Note): string[] {
  const title = noteHeading(note)
  if (!title.includes(',')) return []
  const parts = title.split(/,|\s+en\s+/i).map(p => p.trim()).filter(Boolean)
  if (parts.length < 2) return []
  return parts.map(p => p.charAt(0).toUpperCase() + p.slice(1))
}

