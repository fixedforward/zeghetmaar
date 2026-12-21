import { useEffect, useState, type ComponentProps } from 'react'
import type { VocabularyPicture } from '../types'
import { openChatGptWithPromptAsync } from '../lib/chatgpt'
import { addVocabularyPicturesPrompt } from '../lib/prompts'
import type { useVocabularyPictures } from '../hooks/useVocabularyPictures'
import { PICTURE_PRACTICE_SIZE_OPTIONS, usePicturePractice } from '../hooks/usePicturePractice'
import { usePictureUpload } from '../hooks/usePictureUpload'
import { PicturePractice } from './PicturePractice'
import { PictureUploadForm } from './PictureUploadForm'
import { PracticeCounter } from './PracticeCounter'

const ALL_TOPICS = ''

type Props = ReturnType<typeof useVocabularyPictures> & {
  isLoggedIn: boolean
  isAdmin: boolean
  tracker: ComponentProps<typeof PracticeCounter>
}

export function AfbeeldingenTab({ isLoggedIn, isAdmin, tracker, ...vocabulary }: Props) {
  const { topics, loading, error, texts, folderUrl, loadTopics, loadTexts, deletePictureAsync, saveTextAsync } = vocabulary
  const practice = usePicturePractice(tracker.onCheckIn)
  const [topic, setTopic] = useState(ALL_TOPICS)
  const [copiedPrompt, setCopiedPrompt] = useState(false)
  const [lastRound, setLastRound] = useState<VocabularyPicture[]>([])
  const [showUpload, setShowUpload] = useState(false)
  const upload = usePictureUpload(() => loadTopics(true))

  useEffect(() => {
    if (isLoggedIn) loadTopics()
  }, [isLoggedIn, loadTopics])

  if (!isLoggedIn) {
    return <p className="text-sm text-gray-500">Log in om met je afbeeldingen te oefenen.</p>
  }

  const chosen = topics.filter(t => topic === ALL_TOPICS || t.name === topic).flatMap(t => t.pictures)
  const startWith = (pictures: VocabularyPicture[]) => {
    setLastRound(pictures)
    loadTexts(practice.start(pictures))
  }

  const deleteFromRoundAsync = async (picture: VocabularyPicture) => {
    const deleteError = await deletePictureAsync(picture)
    if (deleteError) return deleteError
    setLastRound(prev => prev.filter(p => p.id !== picture.id))
    practice.removeCurrent()
    return null
  }

  const openChatGptToAddAsync = async () => {
    if (!folderUrl) return
    setCopiedPrompt((await openChatGptWithPromptAsync(addVocabularyPicturesPrompt(folderUrl))) === 'clipboard')
  }

  if (practice.active) {
    return (
      <PicturePractice
        practice={practice}
        texts={texts}
        onRestart={() => startWith(lastRound)}
        onDelete={deleteFromRoundAsync}
        onSaveText={saveTextAsync}
      />
    )
  }

  return (
    <div className="space-y-4">
      <PracticeCounter {...tracker} />
      <div className="flex justify-between items-start gap-3">
        <p className="text-sm text-gray-500">
          Beschrijf elke afbeelding hardop in het Nederlands, daarna zie je de betekenis uit het .txt-bestand met dezelfde naam ernaast in Drive.
        </p>
        <div className="flex flex-wrap justify-end gap-2 shrink-0">
          {isAdmin && (
            <button
              onClick={openChatGptToAddAsync}
              disabled={!folderUrl}
              title="Opent ChatGPT met de link naar je Drive-map en de opdracht het instructiebestand in de map te volgen"
              className="px-3 py-1 text-sm rounded border border-purple-300 text-purple-700 hover:bg-purple-50 disabled:opacity-50"
            >
              Toevoegen via ChatGPT ↗
            </button>
          )}
          <button
            onClick={() => setShowUpload(!showUpload)}
            className="px-3 py-1 text-sm bg-green-500 text-white rounded hover:bg-green-600"
          >
            {showUpload ? '✕ Sluiten' : '+ Afbeelding toevoegen'}
          </button>
        </div>
      </div>
      {copiedPrompt && <p className="text-xs text-gray-500">De opdracht staat op je klembord: plak hem in ChatGPT met ⌘V.</p>}
      {showUpload && (
        <section aria-label="Afbeelding toevoegen" className="border rounded p-4 bg-gray-50">
          <PictureUploadForm upload={upload} topicNames={topics.map(t => t.name)} />
        </section>
      )}
      {loading && <p className="text-sm text-gray-400">Afbeeldingen laden…</p>}
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
      {!loading && !error && topics.length === 0 && (
        <p className="text-sm text-gray-500">Nog geen afbeeldingen. Zet ze in Drive in een submap per onderwerp.</p>
      )}
      {topics.length > 0 && (
        <>
          <div className="flex flex-wrap items-end gap-2">
            <label className="text-sm text-gray-600">
              Onderwerp
              <select value={topic} onChange={e => setTopic(e.target.value)} className="block mt-1 text-sm border rounded px-2 py-1.5 bg-white">
                <option value={ALL_TOPICS}>Alle onderwerpen</option>
                {topics.map(t => <option key={t.name} value={t.name}>{t.name} ({t.pictures.length})</option>)}
              </select>
            </label>
            <label className="text-sm text-gray-600">
              Aantal
              <select value={String(practice.size)} onChange={e => practice.setSize(Number(e.target.value))} className="block mt-1 text-sm border rounded px-2 py-1.5 bg-white">
                {PICTURE_PRACTICE_SIZE_OPTIONS.map(n => <option key={n} value={String(n)}>{n === Infinity ? 'alle' : n}</option>)}
              </select>
            </label>
            <button
              onClick={() => startWith(chosen)}
              disabled={chosen.length === 0}
              className="px-4 py-1.5 text-sm rounded bg-blue-500 text-white hover:bg-blue-600 disabled:opacity-50"
            >
              Start
            </button>
          </div>
          <ul className="text-sm text-gray-600 space-y-1">
            {topics.map(t => {
              const withText = t.pictures.filter(p => p.textFileId).length
              return (
                <li key={t.name}>
                  <button
                    type="button"
                    onClick={() => startWith(t.pictures)}
                    title={`Oefen ${t.name}`}
                    className="w-full flex justify-between gap-2 border rounded px-3 py-2 bg-white text-left hover:bg-gray-50 hover:border-blue-300"
                  >
                    <span className="font-medium text-gray-800">{t.name}</span>
                    <span className="text-gray-400">
                      {t.pictures.length} {t.pictures.length === 1 ? 'afbeelding' : 'afbeeldingen'} · {withText} met uitleg
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
        </>
      )}
    </div>
  )
}
