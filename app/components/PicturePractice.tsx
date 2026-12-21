import { useState, type ReactNode } from 'react'
import type { VocabularyPicture } from '../types'
import type { usePicturePractice } from '../hooks/usePicturePractice'
import { SECONDS_PER_PICTURE } from '../hooks/usePicturePractice'
import { vocabularyImageUrl, type PictureText } from '../hooks/useVocabularyPictures'
import { useRevealMarkShortcuts } from '../hooks/useRevealMarkShortcuts'
import { baseName } from '../lib/fileName'
import { CardScratchField } from './CardScratchField'
import { EditableText } from './EditableText'
import { ConfirmDeleteModal } from './ConfirmDeleteModal'
import { FocusScreen } from './FocusScreen'
import { MarkButtons } from './MarkButtons'

type Props = {
  practice: ReturnType<typeof usePicturePractice>
  texts: Record<string, PictureText>
  onRestart: () => void
  // Returns the error message, or null when the picture was deleted.
  onDelete: (picture: VocabularyPicture) => Promise<string | null>
  // Returns the error message, or null when the meaning was saved.
  onSaveText: (picture: VocabularyPicture, text: string) => Promise<string | null>
}

export function PicturePractice({ practice, texts, onRestart, onDelete, onSaveText }: Props) {
  const { current, revealed, reveal, markAndNext } = practice
  useRevealMarkShortcuts(!!current, revealed, reveal, markAndNext)

  const focusScreen = (children: ReactNode) => (
    <FocusScreen
      title="Afbeeldingen"
      progress={{ current: practice.finished ? practice.queueLength : practice.cardIndex + 1, total: practice.queueLength }}
      status={current ? current.topic : 'Klaar'}
      shortcuts={revealed ? [{ keys: '1', label: 'fout' }, { keys: '2', label: 'goed' }] : [{ keys: 'Spatie', label: 'toon betekenis' }]}
      onStop={practice.stop}
    >
      {children}
    </FocusScreen>
  )

  if (practice.finished) {
    return focusScreen(
      <div className="border rounded-3xl p-6 bg-white space-y-3 text-center">
        <p className="text-lg font-medium">
          {practice.total} {practice.total === 1 ? 'afbeelding' : 'afbeeldingen'} beschreven
        </p>
        <p className="text-sm text-gray-600">{practice.score} van {practice.total} in één keer goed</p>
        <div className="flex justify-center gap-2">
          <button onClick={onRestart} className="px-4 py-2 text-sm rounded bg-blue-500 text-white hover:bg-blue-600">Nog een ronde</button>
          <button onClick={practice.stop} className="px-4 py-2 text-sm rounded border hover:bg-gray-50">Terug</button>
        </div>
      </div>
    )
  }

  if (!current) return null

  const text = texts[current.id]

  return focusScreen(
    <div className="border rounded-3xl p-4 sm:p-6 bg-white space-y-4">
      <div className="flex items-center justify-between text-sm">
        <span className="flex items-center gap-3">
          <span className="font-medium text-gray-700">{current.topic}</span>
          <DeletePictureButton key={current.id} name={baseName(current.name)} onDelete={() => onDelete(current)} />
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
      <CardScratchField key={`scratch-${practice.cardIndex}`} revealed={revealed} onReveal={reveal} speech />
      {revealed
        ? (
          <>
            {text === undefined && <p className="text-sm text-gray-400 text-center">Uitleg laden…</p>}
            {text !== undefined && (
              <PictureTextEditor key={current.id} text={text} onSave={value => onSaveText(current, value)} />
            )}
            <MarkButtons onMark={markAndNext} />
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

function PictureTextEditor({ text, onSave }: { text: string | null; onSave: (text: string) => Promise<string | null> }) {
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const saveAsync = async (value: string) => {
    setSaving(true)
    setError(null)
    const message = await onSave(value)
    setSaving(false)
    setError(message)
    return !message
  }

  return (
    <div className="space-y-1">
      <EditableText
        text={text ?? ''}
        saving={saving}
        onSave={saveAsync}
        textClassName="whitespace-pre-wrap text-lg text-gray-900"
        multiline
        placeholder="Nog geen uitleg."
        label="Uitleg"
        editLabel={text ? 'Uitleg bewerken' : '+ Uitleg schrijven'}
      />
      {saving && <p className="text-xs text-gray-500">Opslaan in Drive…</p>}
      {error && <p role="alert" className="text-xs text-red-600">{error}</p>}
    </div>
  )
}

function DeletePictureButton({ name, onDelete }: { name: string; onDelete: () => Promise<string | null> }) {
  const [confirming, setConfirming] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const deleteAsync = async () => {
    setDeleting(true)
    setError(null)
    const message = await onDelete()
    if (!message) return
    setDeleting(false)
    setConfirming(false)
    setError(message)
  }

  return (
    <>
      <button
        onClick={() => setConfirming(true)}
        disabled={deleting}
        title="Naar de Afvalbak in Drive"
        className="text-xs text-red-400 hover:text-red-600 shrink-0 disabled:opacity-50"
      >
        ✕ Verwijderen
      </button>
      {error && <span role="alert" className="text-xs text-red-600">{error}</span>}
      <ConfirmDeleteModal
        open={confirming}
        title="Afbeelding verwijderen"
        message={`Weet je zeker dat je "${name}" wilt verwijderen? De afbeelding en de uitleg gaan naar de Afvalbak in Drive.`}
        deleting={deleting}
        onConfirm={deleteAsync}
        onCancel={() => setConfirming(false)}
      />
    </>
  )
}
