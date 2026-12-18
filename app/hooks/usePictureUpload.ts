import { useCallback, useEffect, useRef, useState } from 'react'
import { baseName } from '../lib/fileName'
import { shrinkImageAsync } from '../lib/imageResize'
import { isValidPictureName, toPictureName } from '../lib/pictureUpload'

async function postPictureAsync(url: string, picture: Blob, fields: Record<string, string>, fallbackError: string) {
  const form = new FormData()
  form.append('file', picture, 'afbeelding.jpg')
  for (const [key, value] of Object.entries(fields)) form.append(key, value)
  const res = await fetch(url, { method: 'POST', body: form })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data.error || fallbackError)
  return data
}

// Pick a picture, let Claude draft its name and meaning only when asked (it costs money), edit them, then save both to Drive.
export function usePictureUpload(onSaved: () => void) {
  const [picture, setPicture] = useState<Blob | null>(null)
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  const [name, setName] = useState('')
  const [topic, setTopic] = useState('')
  const [text, setText] = useState('')
  const [describing, setDescribing] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // A draft for an earlier picture must not overwrite the one for the picture picked after it.
  const pickCount = useRef(0)

  useEffect(() => () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl)
  }, [previewUrl])

  const describePictureAsync = useCallback(async (image: Blob) => {
    const pick = pickCount.current
    setDescribing(true)
    setError(null)
    try {
      const draft = await postPictureAsync('/api/vocabulary/describe', image, {}, 'AI request niet gelukt.')
      if (pick !== pickCount.current) return
      setName(draft.name)
      setText(draft.text)
    } catch (err) {
      if (pick !== pickCount.current) return
      const message = (err as Error).message
      console.error('[usePictureUpload] Failed to describe picture:', message)
      setError(message)
    } finally {
      if (pick === pickCount.current) setDescribing(false)
    }
  }, [])

  // The name starts as the file's own name: `kom.png` → `kom`.
  const pickFileAsync = async (file: File) => {
    pickCount.current++
    setError(null)
    setName(toPictureName(baseName(file.name)))
    setText('')
    setDescribing(false)
    let image: Blob
    try {
      image = await shrinkImageAsync(file)
    } catch (err) {
      setPicture(null)
      setPreviewUrl(null)
      setError((err as Error).message)
      return
    }
    setPicture(image)
    setPreviewUrl(URL.createObjectURL(image))
  }

  // Overwrites the name and meaning with Claude's draft.
  const describeAsync = async () => {
    if (!picture) return
    pickCount.current++
    await describePictureAsync(picture)
  }

  const reset = () => {
    pickCount.current++
    setPicture(null)
    setPreviewUrl(null)
    setName('')
    setText('')
    setDescribing(false)
    setError(null)
  }

  const canSave = !!picture && isValidPictureName(name.trim()) && isValidPictureName(topic.trim()) && !!text.trim()
    && !describing && !saving

  // Returns whether saving worked; the topic stays, so the next picture can go to the same one.
  const saveAsync = async (): Promise<boolean> => {
    if (!picture || !canSave) return false
    setSaving(true)
    setError(null)
    try {
      await postPictureAsync('/api/vocabulary', picture, { name: name.trim(), topic: topic.trim(), text: text.trim() },
        'Kon de afbeelding niet opslaan.')
      reset()
      onSaved()
      return true
    } catch (err) {
      const message = (err as Error).message
      console.error('[usePictureUpload] Failed to save picture:', message)
      setError(message)
      return false
    } finally {
      setSaving(false)
    }
  }

  return {
    hasPicture: !!picture, previewUrl, name, setName, topic, setTopic, text, setText,
    describing, saving, error, canSave, pickFileAsync, describeAsync, saveAsync, reset,
  }
}
