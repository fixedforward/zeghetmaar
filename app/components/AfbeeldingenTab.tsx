import { useEffect, useState, type ComponentProps } from 'react'
import type { useVocabularyPictures } from '../hooks/useVocabularyPictures'
import { PICTURE_PRACTICE_SIZE_OPTIONS, usePicturePractice } from '../hooks/usePicturePractice'
import { PicturePractice } from './PicturePractice'
import { PracticeCounter } from './PracticeCounter'

const ALL_TOPICS = ''

type Props = ReturnType<typeof useVocabularyPictures> & {
  isLoggedIn: boolean
  tracker: ComponentProps<typeof PracticeCounter>
}

export function AfbeeldingenTab({ isLoggedIn, tracker, ...vocabulary }: Props) {
  const { topics, loading, error, texts, loadTopics, loadTexts } = vocabulary
  const practice = usePicturePractice(tracker.onCheckIn)
  const [topic, setTopic] = useState(ALL_TOPICS)

  useEffect(() => {
    if (isLoggedIn) loadTopics()
  }, [isLoggedIn, loadTopics])

  if (!isLoggedIn) {
    return <p className="text-sm text-gray-500">Log in om met je afbeeldingen te oefenen.</p>
  }

  const chosen = topics.filter(t => topic === ALL_TOPICS || t.name === topic).flatMap(t => t.pictures)
  const start = () => loadTexts(practice.start(chosen))

  if (practice.active) {
    return <PicturePractice practice={practice} texts={texts} onRestart={start} />
  }

  return (
    <div className="space-y-4">
      <PracticeCounter {...tracker} />
      <p className="text-sm text-gray-500">
        Beschrijf elke afbeelding hardop in het Nederlands, daarna zie je de betekenis uit het .txt-bestand met dezelfde naam ernaast in Drive.
      </p>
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
              <select value={practice.size} onChange={e => practice.setSize(Number(e.target.value))} className="block mt-1 text-sm border rounded px-2 py-1.5 bg-white">
                {PICTURE_PRACTICE_SIZE_OPTIONS.map(n => <option key={n} value={n}>{n}</option>)}
              </select>
            </label>
            <button
              onClick={start}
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
                <li key={t.name} className="flex justify-between border rounded px-3 py-2 bg-white">
                  <span className="font-medium text-gray-800">{t.name}</span>
                  <span className="text-gray-400">{t.pictures.length} afbeeldingen · {withText} met uitleg</span>
                </li>
              )
            })}
          </ul>
        </>
      )}
    </div>
  )
}
