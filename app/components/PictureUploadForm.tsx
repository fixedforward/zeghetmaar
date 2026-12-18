import { useId } from 'react'
import type { usePictureUpload } from '../hooks/usePictureUpload'

type Props = {
  upload: ReturnType<typeof usePictureUpload>
  topicNames: string[]
}

export function PictureUploadForm({ upload, topicNames }: Props) {
  const topicListId = useId()
  const name = upload.name.trim() || 'naam'

  return (
    <details className="border rounded bg-white">
      <summary className="cursor-pointer px-3 py-2 text-sm font-medium text-gray-700">+ Afbeelding toevoegen</summary>
      <div className="p-3 space-y-3 text-sm text-gray-600">
        <label className="block">
          Afbeelding
          <input
            type="file"
            accept="image/*"
            onChange={e => {
              const file = e.target.files?.[0]
              if (file) upload.pickFileAsync(file)
              e.target.value = ''
            }}
            className="block mt-1 text-sm"
          />
        </label>
        {upload.previewUrl && <img src={upload.previewUrl} alt="Nieuwe afbeelding" className="max-h-48 w-auto rounded-xl" />}
        {upload.hasPicture && (
          <>
            <label className="block">
              Onderwerp
              <input
                list={topicListId}
                value={upload.topic}
                onChange={e => upload.setTopic(e.target.value)}
                placeholder="Kies of typ een nieuw onderwerp"
                className="block w-full mt-1 p-2 border rounded"
              />
              <datalist id={topicListId}>
                {topicNames.map(n => <option key={n} value={n} />)}
              </datalist>
            </label>
            <label className="block">
              Naam
              <input value={upload.name} onChange={e => upload.setName(e.target.value)} className="block w-full mt-1 p-2 border rounded" />
              <span className="text-xs text-gray-400">Wordt {name}.jpg en {name}.txt</span>
            </label>
            <label className="block">
              Betekenis
              <textarea
                value={upload.text}
                onChange={e => upload.setText(e.target.value)}
                rows={6}
                placeholder={upload.describing ? 'Uitleg maken…' : 'de zon – the sun'}
                className="block w-full mt-1 p-2 border rounded font-mono text-sm"
              />
            </label>
          </>
        )}
        {upload.describing && <p className="text-gray-400">Uitleg maken…</p>}
        {upload.error && <p role="alert" className="text-red-600">{upload.error}</p>}
        {upload.hasPicture && (
          <div className="flex flex-wrap gap-2">
            <button
              onClick={() => upload.describeAsync()}
              disabled={upload.describing || upload.saving}
              className="px-4 py-1.5 rounded border hover:bg-gray-50 disabled:opacity-50"
            >
              {upload.text.trim() ? 'Opnieuw maken met AI' : 'Uitleg maken met AI'}
            </button>
            <button
              onClick={() => upload.saveAsync()}
              disabled={!upload.canSave}
              className="px-4 py-1.5 rounded bg-blue-500 text-white hover:bg-blue-600 disabled:opacity-50"
            >
              {upload.saving ? 'Opslaan…' : 'Opslaan in Drive'}
            </button>
            <button onClick={upload.reset} disabled={upload.saving} className="px-4 py-1.5 rounded border hover:bg-gray-50 disabled:opacity-50">
              Annuleren
            </button>
          </div>
        )}
      </div>
    </details>
  )
}
