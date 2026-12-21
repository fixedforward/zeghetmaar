import { useState } from 'react'
import type { ListeningTreeFolder } from '../types'
import { ConfirmDeleteModal } from './ConfirmDeleteModal'

export function listeningPlayerUrl(folderId: string, fileId: string): string {
  return `/luisteren-test?folder=${encodeURIComponent(folderId)}&file=${encodeURIComponent(fileId)}`
}

type Props = {
  folder: ListeningTreeFolder
  onAddSubtitles?: (videoId: string, file: File) => void
  onDelete?: (videoId: string) => void
}

function DeleteVideoButton({ name, onConfirm }: { name: string; onConfirm: () => void }) {
  const [confirming, setConfirming] = useState(false)

  return (
    <>
      <button type="button" onClick={() => setConfirming(true)} className="text-xs text-red-600 hover:underline">
        ✕ Verwijderen
      </button>
      <ConfirmDeleteModal
        open={confirming}
        title="Video verwijderen"
        message={`Weet je zeker dat je "${name}" wilt verwijderen? Het bestand en de ondertitels gaan naar de Afvalbak in Drive.`}
        deleting={false}
        onConfirm={() => { setConfirming(false); onConfirm() }}
        onCancel={() => setConfirming(false)}
      />
    </>
  )
}

export function ListeningTree({ folder, onAddSubtitles, onDelete }: Props) {
  return (
    <ul className="space-y-1">
      {folder.folders.map(sub => (
        <li key={sub.id}>
          <details>
            <summary className="cursor-pointer text-sm text-gray-700">{sub.name}</summary>
            <div className="pl-5 mt-1">
              <ListeningTree folder={sub} onAddSubtitles={onAddSubtitles} onDelete={onDelete} />
            </div>
          </details>
        </li>
      ))}
      {folder.files.map(file => (
        <li key={file.id} className="flex flex-wrap items-baseline gap-x-2 text-sm">
          <a href={listeningPlayerUrl(folder.id, file.id)} className="text-blue-600 hover:underline">
            {file.name}
          </a>
          {!file.hasSubtitles && <span className="text-xs text-orange-600">geen ondertitels</span>}
          {!file.hasSubtitles && onAddSubtitles && (
            <label className="text-xs text-blue-600 hover:underline cursor-pointer">
              + Ondertitels
              <input
                type="file"
                accept=".srt"
                aria-label={`Ondertitels voor ${file.name}`}
                onChange={e => {
                  const subtitles = e.target.files?.[0]
                  if (subtitles) onAddSubtitles(file.id, subtitles)
                  e.target.value = ''
                }}
                className="sr-only"
              />
            </label>
          )}
          {onDelete && <DeleteVideoButton name={file.name} onConfirm={() => onDelete(file.id)} />}
        </li>
      ))}
    </ul>
  )
}
