import { useEffect, useMemo, useState, type ComponentProps } from 'react'
import type { useListeningTree } from '../hooks/useListeningTree'
import { ListeningTree, listeningPlayerUrl } from './ListeningTree'
import { ListeningUploadForm } from './ListeningUploadForm'
import { useLastVideo } from '../hooks/useLastVideo'
import { listeningFolderPaths, useListeningUpload } from '../hooks/useListeningUpload'
import { PracticeCounter } from './PracticeCounter'

type Props = {
  isLoggedIn: boolean
  listeningTree: ReturnType<typeof useListeningTree>
  tracker: ComponentProps<typeof PracticeCounter>
}

export function LuisterenTab({ isLoggedIn, listeningTree, tracker }: Props) {
  const lastVideo = useLastVideo()
  const [showUpload, setShowUpload] = useState(false)
  const { tree, loadTree } = listeningTree
  const folders = useMemo(() => (tree ? listeningFolderPaths(tree) : []), [tree])
  const upload = useListeningUpload(folders, () => {
    setShowUpload(false)
    loadTree(true)
  })

  useEffect(() => {
    if (isLoggedIn) listeningTree.loadTree()
  }, [isLoggedIn, listeningTree.loadTree])

  if (!isLoggedIn) {
    return <p className="text-sm text-gray-500">Log in om je luisterbestanden te zien.</p>
  }

  return (
    <div className="space-y-4">
      <PracticeCounter {...tracker} />
      <p className="text-sm font-medium text-blue-800 bg-blue-50 border border-blue-100 rounded p-2">
        Doel: luister elke dag 10 minuten actief en herhaal elke zin die je niet snapt.
      </p>
      <div className="flex flex-wrap gap-2">
        {lastVideo && (
          <a
            href={listeningPlayerUrl(lastVideo.folderId, lastVideo.fileId)}
            className="inline-block px-3 py-1.5 text-sm rounded bg-blue-500 text-white hover:bg-blue-600"
          >
            ▶ Verder kijken: {lastVideo.name}
          </a>
        )}
        <a href="/luisteren-oefenen" className="inline-block px-3 py-1.5 text-sm rounded bg-teal-500 text-white hover:bg-teal-600">
          Moeilijk te verstaan oefenen
        </a>
        <button
          onClick={() => setShowUpload(v => !v)}
          className="px-3 py-1.5 text-sm rounded bg-green-500 text-white hover:bg-green-600"
        >
          {showUpload ? '✕ Sluiten' : '+ Video toevoegen'}
        </button>
      </div>
      {showUpload && (
        <section aria-label="Video toevoegen" className="border rounded p-4 bg-gray-50">
          <ListeningUploadForm upload={upload} folderPaths={folders.map(f => f.path)} />
        </section>
      )}
      <section className="border rounded p-3 bg-white space-y-2">
        <h2 className="text-sm font-medium text-gray-700">Video&apos;s en audio uit Drive</h2>
        {listeningTree.loading && <p className="text-sm text-gray-400">Laden...</p>}
        {listeningTree.error && <p className="text-sm text-red-500">{listeningTree.error}</p>}
        {!showUpload && upload.error && <p role="alert" className="text-sm text-red-600">{upload.error}</p>}
        {listeningTree.tree && (listeningTree.tree.folders.length > 0 || listeningTree.tree.files.length > 0
          ? <ListeningTree folder={listeningTree.tree} onAddSubtitles={upload.uploadSubtitlesAsync} onDelete={upload.deleteVideoAsync} />
          : <p className="text-sm text-gray-400">Geen .mp3- of .mp4-bestanden gevonden.</p>)}
      </section>
    </div>
  )
}
