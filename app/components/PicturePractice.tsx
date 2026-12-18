import { useEffect, useState, type ReactNode } from 'react'
import type { VocabularyPicture } from '../types'
import type { usePicturePractice } from '../hooks/usePicturePractice'
import { SECONDS_PER_PICTURE } from '../hooks/usePicturePractice'
import { vocabularyImageUrl, type PictureText } from '../hooks/useVocabularyPictures'
import { isModalOpen, isTypingTarget } from '../lib/keyboard'
import { baseName } from '../lib/fileName'
import { ConfirmDeleteButton } from './ConfirmDeleteButton'
import { FocusScreen } from './FocusScreen'

type Props = {
  practice: ReturnType<typeof usePicturePractice>
  texts: Record<string, PictureText>
  onRestart: () => void
  // Returns the error message, or null when the picture was deleted.
  onDelete: (picture: VocabularyPicture) => Promise<string | null>
}

export function PicturePractice({ practice, texts, onRestart, onDelete }: Props) {
  const { current, revealed, reveal, next } = practice

  useEffect(() => {
    if (!current) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (isTypingTarget(e.target) || isModalOpen() || e.metaKey || e.ctrlKey || e.altKey) return
      if (e.key !== ' ' && e.key !== 'Enter') return
      e.preventDefault()
      if (revealed) next()
      else reveal()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [current, revealed, reveal, next])

  const focusScreen = (children: ReactNode) => (
    <FocusScreen
      title="Afbeeldingen"
      progress={{ current: practice.finished ? practice.queueLength : practice.cardIndex + 1, total: practice.queueLength }}
      status={current ? current.topic : 'Klaar'}
      shortcuts={[{ keys: 'Spatie', label: revealed ? 'volgende' : 'toon betekenis' }]}
      onStop={practice.stop}
    >
      {children}
    </FocusScreen>
  )

  if (practice.finished) {
    return focusScreen(
      <div className="border rounded-3xl p-6 bg-white space-y-3 text-center">
        <p className="text-lg font-medium">
          {practice.queueLength} {practice.queueLength === 1 ? 'afbeelding' : 'afbeeldingen'} beschreven
        </p>
        <div className="flex justify-center gap-2">
          <button onClick={onRestart} className="px-4 py-2 text-sm rounded bg-blue-500 text-white hover:bg-blue-600">Nog een ronde</button>
          <button onClick={practice.stop} className="px-4 py-2 text-sm rounded border hover:bg-gray-50">Terug</button>
        </div>
      </div>
    )
  }

  if (!current) return null

  const text = texts[current.id]
  const isLast = practice.cardIndex + 1 >= practice.queueLength

  return focusScreen(
    <div className="border rounded-3xl p-4 sm:p-6 bg-white space-y-4">
      <div className="flex items-center justify-between text-sm">
        <span className="flex items-center gap-3">
          <span className="font-medium text-gray-700">{current.topic}</span>
          <DeletePictureButton key={current.id} onDelete={() => onDelete(current)} />
        </span>
        <span className={revealed ? 'text-gray-400' : practice.secondsLeft <= 10 ? 'text-red-600 font-medium' : 'text-gray-600'}>
          {revealed ? 'Betekenis' : `${practice.secondsLeft} s`}
        </span>
      </div>
      {!revealed && (
        <div className="h-1 bg-gray-100 rounded overflow-hidden">
          <div className="h-full bg-blue-500 transition-all" style={{ width: `${(practice.secondsLeft / SECONDS_PER_PICTURE) * 100}%` }} />
        </div>
      )}
      <img
        key={current.id}
        src={vocabularyImageUrl(current)}
        alt={`Afbeelding bij ${current.topic}`}
        className="mx-auto max-h-[50vh] w-auto rounded-xl object-contain"
      />
      {revealed
        ? (
          <>
            {text === undefined && <p className="text-sm text-gray-400 text-center">Uitleg laden…</p>}
            {text === null && (
              <p className="text-sm text-gray-500 text-center">
                Nog geen uitleg. Zet <span className="font-mono">{baseName(current.name)}.txt</span> naast de afbeelding in Drive.
              </p>
            )}
            {text && <p className="whitespace-pre-wrap text-lg text-gray-900">{text}</p>}
            <div className="flex justify-center">
              <button onClick={next} className="min-h-11 px-5 text-sm font-semibold rounded-xl bg-blue-500 text-white hover:bg-blue-600">
                {isLast ? 'Klaar (Spatie)' : 'Volgende (Spatie)'}
              </button>
            </div>
          </>
        )
        : (
          <>
            <p className="text-sm text-amber-700 text-center">Beschrijf hardop wat je ziet, met zoveel mogelijk woorden.</p>
            <div className="flex justify-center">
              <button onClick={reveal} className="min-h-11 px-5 text-sm font-semibold rounded-xl bg-blue-500 text-white hover:bg-blue-600">Toon betekenis (Spatie)</button>
            </div>
          </>
        )}
    </div>
  )
}

function DeletePictureButton({ onDelete }: { onDelete: () => Promise<string | null> }) {
  const [deleting, setDeleting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const deleteAsync = async () => {
    setDeleting(true)
    setError(null)
    const message = await onDelete()
    if (!message) return
    setDeleting(false)
    setError(message)
  }

  return (
    <>
      <ConfirmDeleteButton onDelete={deleteAsync} deleting={deleting} title="Naar de Afvalbak in Drive" />
      {error && <span role="alert" className="text-xs text-red-600">{error}</span>}
    </>
  )
}
