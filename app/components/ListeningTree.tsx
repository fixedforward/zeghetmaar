import type { ListeningTreeFolder } from '../types'

export function listeningPlayerUrl(folderId: string, fileId: string): string {
  return `/luisteren-test?folder=${encodeURIComponent(folderId)}&file=${encodeURIComponent(fileId)}`
}

type Props = {
  folder: ListeningTreeFolder
  onAddSubtitles?: (videoId: string, file: File) => void
}

export function ListeningTree({ folder, onAddSubtitles }: Props) {
  return (
    <ul className="space-y-1">
      {folder.folders.map(sub => (
        <li key={sub.id}>
          <details>
            <summary className="cursor-pointer text-sm text-gray-700">{sub.name}</summary>
            <div className="pl-5 mt-1">
              <ListeningTree folder={sub} onAddSubtitles={onAddSubtitles} />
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
        </li>
      ))}
    </ul>
  )
}
