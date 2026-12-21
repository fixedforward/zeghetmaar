import { useCallback, useRef, useState } from 'react'
import type { VocabularyPicture, VocabularyTopic } from '../types'

// The meaning of a picture: its .txt text, null when it has none or it failed to load.
export type PictureText = string | null

export function vocabularyImageUrl(picture: Pick<VocabularyPicture, 'id'>): string {
  return `/api/vocabulary/image/${picture.id}`
}

export function useVocabularyPictures(isAdmin: boolean) {
  const [topics, setTopics] = useState<VocabularyTopic[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [texts, setTexts] = useState<Record<string, PictureText>>({})
  // The pictures folder's Drive link; null until loaded or when it failed.
  const [folderUrl, setFolderUrl] = useState<string | null>(null)
  const requested = useRef(false)
  const requestedTexts = useRef(new Set<string>())

  const loadTopics = useCallback((force = false) => {
    if (!force && requested.current) return
    requested.current = true
    setLoading(true)
    setError(null)
    if (isAdmin) {
      fetch('/api/vocabulary/folder')
        .then(async res => {
          const data = await res.json().catch(() => ({}))
          if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`)
          setFolderUrl(data.url)
        })
        .catch((err: Error) => console.error('[useVocabularyPictures] Failed to load the folder link:', err.message))
    }
    fetch('/api/vocabulary')
      .then(async res => {
        const data = await res.json().catch(() => ({}))
        if (!res.ok) throw new Error(data.error || 'Kon de afbeeldingenmap niet laden.')
        setTopics(data)
      })
      .catch((err: Error) => {
        console.error('[useVocabularyPictures]', err.message)
        setError(err.message)
      })
      .finally(() => setLoading(false))
  }, [isAdmin])

  // Loads each picture's .txt once, in the background.
  const loadTexts = useCallback((pictures: VocabularyPicture[]) => {
    for (const picture of pictures) {
      if (requestedTexts.current.has(picture.id)) continue
      requestedTexts.current.add(picture.id)
      if (!picture.textFileId) {
        setTexts(prev => ({ ...prev, [picture.id]: null }))
        continue
      }
      fetch(`/api/vocabulary/text/${picture.textFileId}`)
        .then(async res => {
          const data = await res.json().catch(() => ({}))
          if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`)
          setTexts(prev => ({ ...prev, [picture.id]: data.text }))
        })
        .catch((err: Error) => {
          console.error('[useVocabularyPictures] Failed to load text:', err.message)
          requestedTexts.current.delete(picture.id)
          setTexts(prev => ({ ...prev, [picture.id]: null }))
        })
    }
  }, [])

  // Moves the picture to the Afvalbak in Drive; returns the error message, or null when it worked.
  const deletePictureAsync = useCallback(async (picture: VocabularyPicture): Promise<string | null> => {
    try {
      const res = await fetch(vocabularyImageUrl(picture), { method: 'DELETE' })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`)
    } catch (err) {
      const message = (err as Error).message
      console.error('[useVocabularyPictures] Failed to delete picture:', message)
      return message
    }
    setTopics(prev => prev
      .map(t => ({ ...t, pictures: t.pictures.filter(p => p.id !== picture.id) }))
      .filter(t => t.pictures.length > 0))
    return null
  }, [])

  // Saves the meaning in the picture's .txt in Drive; returns the error message, or null when it worked.
  const saveTextAsync = useCallback(async (picture: VocabularyPicture, text: string): Promise<string | null> => {
    let saved: { text: string; textFileId: string }
    try {
      const res = await fetch(vocabularyImageUrl(picture), {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`)
      saved = data
    } catch (err) {
      const message = (err as Error).message
      console.error('[useVocabularyPictures] Failed to save text:', message)
      return message
    }
    requestedTexts.current.add(picture.id)
    setTexts(prev => ({ ...prev, [picture.id]: saved.text }))
    setTopics(prev => prev.map(t => ({
      ...t,
      pictures: t.pictures.map(p => (p.id === picture.id ? { ...p, textFileId: saved.textFileId } : p)),
    })))
    return null
  }, [])

  return { topics, loading, error, texts, folderUrl, loadTopics, loadTexts, deletePictureAsync, saveTextAsync }
}
