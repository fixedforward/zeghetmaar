import { useEffect, useState } from 'react'
import type { Note } from '../types'
import type { useNotes } from '../hooks/useNotes'
import { toTopic, useTopicQuiz } from '../hooks/useTopicQuiz'
import { openChatGptWithPromptAsync } from '../lib/chatgpt'
import { filterNotes, noteHeading, noteSubtopics } from '../lib/notes'
import { TOPIC_SENTENCE_COUNT, topicTranslationChatGptPrompt } from '../lib/prompts'
import { PracticeChoiceModal } from './PracticeChoiceModal'
import { SearchInput } from './SearchInput'
import { TopicQuiz } from './TopicQuiz'

type Entry = { key: string; note: Note; focus?: string; label: string; detail: string }

// One row per note, or per part of a note whose title lists several ("A, b en c"), plus the whole note.
function topicEntries(notes: Note[]): Entry[] {
  return notes.flatMap(note => {
    const heading = noteHeading(note)
    const firstLine = note.text.split('\n').find(line => line.trim() && line !== heading) ?? ''
    const parts = noteSubtopics(note)
    const whole = { key: note.id, note, label: heading, detail: parts.length > 0 ? 'Alle delen door elkaar' : firstLine }
    return [
      ...parts.map(part => ({ key: `${note.id}:${part}`, note, focus: part, label: part, detail: `Uit: ${heading}` })),
      whole,
    ]
  })
}

type Props = Pick<ReturnType<typeof useNotes>, 'notes' | 'loading' | 'saving' | 'error' | 'loadNotes' | 'setHiddenInGrammarAsync'> & {
  isLoggedIn: boolean
}

// Grammatica: practice a grammar topic from my Notities by translating English sentences about it.
export function GrammaticaTab({ notes, loading, saving, error, loadNotes, setHiddenInGrammarAsync, isLoggedIn }: Props) {
  const quiz = useTopicQuiz()
  const [picked, setPicked] = useState<Entry | null>(null)
  const [search, setSearch] = useState('')
  const [clipboardHint, setClipboardHint] = useState(false)

  useEffect(() => {
    if (isLoggedIn) loadNotes()
  }, [isLoggedIn, loadNotes])

  if (!isLoggedIn) return <p className="text-sm text-gray-500">Log in om met je notities te oefenen.</p>
  if (quiz.active) return <TopicQuiz quiz={quiz} />

  const practiceWithChatGptAsync = async (entry: Entry) => {
    const via = await openChatGptWithPromptAsync(topicTranslationChatGptPrompt(toTopic(entry.note, entry.focus)))
    setClipboardHint(via === 'clipboard')
  }

  const visible = notes.filter(n => !n.hiddenInGrammar)
  const hidden = notes.filter(n => n.hiddenInGrammar)
  const shown = topicEntries(filterNotes(visible, search))

  return (
    <div className="space-y-4">
      <p className="text-sm text-gray-500">
        Kies een onderwerp uit je Notities en vertaal {TOPIC_SENTENCE_COUNT} Engelse zinnen die precies die grammatica gebruiken.
      </p>
      {clipboardHint && <p className="text-sm text-amber-700">De prompt staat op je klembord: plak hem in ChatGPT met ⌘V.</p>}
      {notes.length > 0 && <SearchInput value={search} onChange={setSearch} placeholder="Zoeken in onderwerpen..." />}
      {loading && <p className="text-sm text-gray-400">Notities laden…</p>}
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
      {!loading && !error && notes.length === 0 && (
        <p className="text-sm text-gray-500">Nog geen notities. Schrijf eerst een onderwerp op in Notities.</p>
      )}
      <ul className="space-y-2">
        {shown.map(entry => (
          <li key={entry.key} className="border rounded-xl bg-white p-3 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="font-medium text-gray-900 truncate">{entry.label}</p>
              <p className="text-xs text-gray-500 truncate">{entry.detail}</p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {!entry.focus && (
                <button
                  onClick={() => setHiddenInGrammarAsync(entry.note.id, true)}
                  disabled={saving}
                  title="Niet meer tonen in Grammatica (de notitie blijft in Notities)"
                  className="px-2 py-2 text-sm text-gray-500 hover:text-gray-800 disabled:opacity-50"
                >
                  Verbergen
                </button>
              )}
              <button
                onClick={() => setPicked(entry)}
                className="px-4 py-2 text-sm font-medium rounded bg-teal-500 text-white hover:bg-teal-600"
              >
                Oefenen
              </button>
            </div>
          </li>
        ))}
      </ul>
      {hidden.length > 0 && (
        <details className="text-sm text-gray-600">
          <summary className="cursor-pointer">Verborgen onderwerpen ({hidden.length})</summary>
          <ul className="mt-2 space-y-1">
            {hidden.map(note => (
              <li key={note.id} className="flex items-center justify-between gap-3 px-3 py-1">
                <span className="truncate">{noteHeading(note)}</span>
                <button
                  onClick={() => setHiddenInGrammarAsync(note.id, false)}
                  disabled={saving}
                  className="text-blue-600 hover:underline disabled:opacity-50 shrink-0"
                >
                  Weer tonen
                </button>
              </li>
            ))}
          </ul>
        </details>
      )}
      <PracticeChoiceModal
        open={picked !== null}
        onClose={() => setPicked(null)}
        title={picked ? `Oefenen: ${picked.label}` : ''}
        choices={picked ? [
          {
            label: 'Vertalen in de app',
            price: 'betaald',
            description: `Claude schrijft ${TOPIC_SENTENCE_COUNT} Engelse zinnen over dit onderwerp. Jij vertaalt ze één voor één door te typen of in te spreken, en Claude kijkt elke vertaling na. Kost een paar cent per sessie.`,
            onChoose: () => quiz.start(picked.note, picked.focus),
          },
          {
            label: 'Vertalen met ChatGPT ↗',
            price: 'gratis',
            description: `Opent ChatGPT met dit onderwerp en je notities. ChatGPT geeft ${TOPIC_SENTENCE_COUNT} zinnen één voor één en kijkt je vertalingen na.`,
            onChoose: () => { practiceWithChatGptAsync(picked) },
          },
        ] : []}
      />
    </div>
  )
}
