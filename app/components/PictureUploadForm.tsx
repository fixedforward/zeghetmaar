import { useId, useState, type DragEvent } from 'react'
import type { usePictureUpload } from '../hooks/usePictureUpload'

type Props = {
  upload: ReturnType<typeof usePictureUpload>
  topicNames: string[]
}

const LABEL = 'block text-sm font-medium text-gray-700 mb-1'
const SECONDARY_BUTTON = 'px-4 py-2 text-sm rounded border border-gray-300 bg-white text-gray-700 hover:bg-gray-50 disabled:opacity-50'

export function PictureUploadForm({ upload, topicNames }: Props) {
  const topicListId = useId()
  const fileInputId = useId()
  const [dragging, setDragging] = useState(false)
  const name = upload.name.trim() || 'naam'

  const pick = (file: File | undefined) => {
    if (file && file.type.startsWith('image/')) upload.pickFileAsync(file)
  }

  const onDrop = (e: DragEvent) => {
    e.preventDefault()
    setDragging(false)
    pick(e.dataTransfer.files[0])
  }

  const fileInput = (
    <input
      id={fileInputId}
      type="file"
      accept="image/*"
      aria-label="Afbeelding"
      onChange={e => {
        pick(e.target.files?.[0])
        e.target.value = ''
      }}
      className="sr-only"
    />
  )

  if (!upload.hasPicture) {
    return (
      <div className="space-y-2">
        <label
          htmlFor={fileInputId}
          onDragOver={e => { e.preventDefault(); setDragging(true) }}
          onDragLeave={() => setDragging(false)}
          onDrop={onDrop}
          className={`flex flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed px-4 py-8 text-center cursor-pointer transition-colors ${
            dragging ? 'border-blue-400 bg-blue-50' : 'border-gray-300 bg-white hover:border-blue-400 hover:bg-blue-50'
          }`}
        >
          <span className="text-3xl" aria-hidden>📷</span>
          <span className="text-sm font-medium text-gray-700">Kies een afbeelding</span>
          <span className="text-xs text-gray-500">of sleep hem hierheen</span>
          {fileInput}
        </label>
        {upload.error && <p role="alert" className="text-sm text-red-600">{upload.error}</p>}
      </div>
    )
  }

  return (
    <div className="grid gap-4 sm:grid-cols-[14rem_1fr]">
      <div className="space-y-2">
        {upload.previewUrl && (
          <img src={upload.previewUrl} alt="Nieuwe afbeelding" className="w-full max-h-56 object-contain rounded-xl border bg-white" />
        )}
        <label htmlFor={fileInputId} className="block text-center text-xs text-blue-600 hover:underline cursor-pointer">
          Andere afbeelding kiezen
          {fileInput}
        </label>
      </div>
      <div className="space-y-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor={`${topicListId}-topic`} className={LABEL}>Onderwerp</label>
            <input
              id={`${topicListId}-topic`}
              list={topicListId}
              value={upload.topic}
              onChange={e => upload.setTopic(e.target.value)}
              placeholder="Kies of typ een nieuw onderwerp"
              className="w-full p-2 border rounded text-sm bg-white"
            />
            <datalist id={topicListId}>
              {topicNames.map(n => <option key={n} value={n} />)}
            </datalist>
          </div>
          <div>
            <label htmlFor={`${topicListId}-name`} className={LABEL}>Naam</label>
            <input
              id={`${topicListId}-name`}
              value={upload.name}
              onChange={e => upload.setName(e.target.value)}
              className="w-full p-2 border rounded text-sm bg-white"
            />
            <span className="text-xs text-gray-400">Wordt {name}.jpg en {name}.txt</span>
          </div>
        </div>
        <div>
          <div className="flex items-center justify-between gap-2 mb-1">
            <label htmlFor={`${topicListId}-text`} className="text-sm font-medium text-gray-700">Betekenis</label>
            <button
              onClick={() => upload.describeAsync()}
              disabled={upload.describing || upload.saving}
              className="text-sm text-purple-600 hover:underline disabled:opacity-50"
            >
              {upload.describing ? 'Uitleg maken…' : upload.text.trim() ? 'Opnieuw maken met AI' : 'Uitleg maken met AI'}
            </button>
          </div>
          <textarea
            id={`${topicListId}-text`}
            value={upload.text}
            onChange={e => upload.setText(e.target.value)}
            rows={6}
            placeholder={upload.describing ? 'Uitleg maken…' : 'de zon – the sun'}
            className="w-full p-2 border rounded font-mono text-sm bg-white"
          />
        </div>
        {upload.error && <p role="alert" className="text-sm text-red-600">{upload.error}</p>}
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => upload.saveAsync()}
            disabled={!upload.canSave}
            className="px-4 py-2 text-sm rounded bg-blue-500 text-white hover:bg-blue-600 disabled:opacity-50"
          >
            {upload.saving ? 'Opslaan…' : 'Opslaan in Drive'}
          </button>
          <button onClick={upload.reset} disabled={upload.saving} className={SECONDARY_BUTTON}>
            Annuleren
          </button>
        </div>
      </div>
    </div>
  )
}
