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

export function useListeningUpload(_folders: ListeningFolderPath[], _onDone: () => void): ListeningUpload {
  throw new Error('Not implemented')
}
