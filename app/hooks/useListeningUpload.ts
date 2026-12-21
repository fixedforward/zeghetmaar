import { useState } from 'react'
import type { ListeningTreeFolder } from '../types'

export interface ListeningFolderPath {
  path: string
  id: string
}

export interface ListeningUploadInput {
  file: File
  subtitle?: File | null
  folderPath: string
}

export interface ListeningUpload {
  progress: number | null
  uploading: boolean
  error: string | null
  uploadAsync: (input: ListeningUploadInput) => Promise<void>
  uploadSubtitlesAsync: (videoId: string, file: File) => Promise<void>
  deleteVideoAsync: (videoId: string) => Promise<void>
}

const UPLOAD_FAILED = 'Uploaden naar Drive is mislukt.'

export function listeningFolderPaths(folder: ListeningTreeFolder, prefix = ''): ListeningFolderPath[] {
  return folder.folders.flatMap(sub => {
    const path = `${prefix}${sub.name}`
    return [{ path, id: sub.id }, ...listeningFolderPaths(sub, `${path}/`)]
  })
}

async function postAsync(url: string, body: BodyInit, headers: Record<string, string> | undefined, fallbackError: string) {
  const res = await fetch(url, { method: 'POST', headers, body })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data.error || fallbackError)
  return data
}

function putFileAsync(url: string, file: File, onProgress: (percent: number) => void): Promise<string> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open('PUT', url)
    xhr.responseType = 'json'
    xhr.upload.onprogress = event => {
      if (event.lengthComputable) onProgress(Math.round(event.loaded / event.total * 100))
    }
    xhr.onload = () => {
      const id = xhr.status >= 200 && xhr.status < 300 ? xhr.response?.id : null
      if (typeof id === 'string') resolve(id)
      else reject(new Error(UPLOAD_FAILED))
    }
    xhr.onerror = () => reject(new Error(UPLOAD_FAILED))
    xhr.send(file)
  })
}

// The browser sends the video straight to Drive through a resumable session that our server starts.
export function useListeningUpload(folders: ListeningFolderPath[], onDone: () => void): ListeningUpload {
  const [progress, setProgress] = useState<number | null>(null)
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const runAsync = async (action: () => Promise<void>) => {
    setUploading(true)
    setError(null)
    try {
      await action()
    } catch (err) {
      const message = (err as Error).message
      console.error('[useListeningUpload]', message)
      setError(message)
    } finally {
      setUploading(false)
      setProgress(null)
    }
  }

  const postSubtitlesAsync = (videoId: string, file: File) => {
    const form = new FormData()
    form.append('file', file)
    form.append('videoId', videoId)
    return postAsync('/api/luisteren/subtitles', form, undefined, 'Kon de ondertitels niet opslaan.')
  }

  const uploadAsync = ({ file, subtitle, folderPath }: ListeningUploadInput) => runAsync(async () => {
    const path = folderPath.trim()
    const folder = folders.find(f => f.path.toLocaleLowerCase('nl') === path.toLocaleLowerCase('nl'))
    const target = !path ? {} : folder ? { folderId: folder.id } : { newFolderName: path }
    const { uploadUrl } = await postAsync(
      '/api/luisteren/upload',
      JSON.stringify({ name: file.name, size: file.size, mimeType: file.type, ...target }),
      { 'Content-Type': 'application/json' },
      'Kon het uploaden niet starten.',
    )
    setProgress(0)
    const videoId = await putFileAsync(uploadUrl, file, setProgress)
    try {
      if (subtitle) await postSubtitlesAsync(videoId, subtitle)
    } catch (err) {
      throw new Error(`De video staat in Drive, maar de ondertitels niet: ${(err as Error).message}`)
    } finally {
      onDone()
    }
  })

  const uploadSubtitlesAsync = (videoId: string, file: File) => runAsync(async () => {
    await postSubtitlesAsync(videoId, file)
    onDone()
  })

  const deleteVideoAsync = (videoId: string) => runAsync(async () => {
    const res = await fetch(`/api/luisteren/media/${encodeURIComponent(videoId)}`, { method: 'DELETE' })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) throw new Error(data.error || 'Kon het bestand niet verwijderen.')
    onDone()
  })

  return { progress, uploading, error, uploadAsync, uploadSubtitlesAsync, deleteVideoAsync }
}
