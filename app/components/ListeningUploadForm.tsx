import { useState } from 'react'
import { FolderSelect } from './FolderSelect'
import type { ListeningUpload } from '../hooks/useListeningUpload'

type Props = {
  upload: ListeningUpload
  folderPaths: string[]
}

const LABEL = 'block text-sm font-medium text-gray-700 mb-1'

export function ListeningUploadForm({ upload, folderPaths }: Props) {
  const [file, setFile] = useState<File | null>(null)
  const [subtitle, setSubtitle] = useState<File | null>(null)
  const [folderPath, setFolderPath] = useState('')

  return (
    <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor="listening-upload-file" className={LABEL}>Video of audio (.mp4 of .mp3)</label>
          <input
            id="listening-upload-file"
            type="file"
            accept=".mp4,.mp3,video/*,audio/*"
            onChange={e => setFile(e.target.files?.[0] ?? null)}
            className="w-full text-sm"
          />
        </div>
        <div>
          <label htmlFor="listening-upload-subtitle" className={LABEL}>Ondertitels (.srt, mag leeg)</label>
          <input
            id="listening-upload-subtitle"
            type="file"
            accept=".srt"
            onChange={e => setSubtitle(e.target.files?.[0] ?? null)}
            className="w-full text-sm"
          />
        </div>
      </div>
      <FolderSelect
        label="Map"
        value={folderPath}
        onChange={setFolderPath}
        options={folderPaths}
        placeholder="Leeg voor de hoofdmap, of kies of typ een nieuwe map"
      />
      {upload.progress !== null && (
        <div role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={upload.progress} className="h-2 rounded bg-gray-200 overflow-hidden">
          <div className="h-full bg-blue-500" style={{ width: `${upload.progress}%` }} />
        </div>
      )}
      {upload.error && <p role="alert" className="text-sm text-red-600">{upload.error}</p>}
      <button
        onClick={() => file && upload.uploadAsync({ file, subtitle, folderPath })}
        disabled={!file || upload.uploading}
        className="px-4 py-2 text-sm rounded bg-blue-500 text-white hover:bg-blue-600 disabled:opacity-50"
      >
        {upload.uploading ? `Uploaden… ${upload.progress ?? 0}%` : 'Uploaden naar Drive'}
      </button>
    </div>
  )
}
