import { useEffect, useState } from 'react'
import type { Note } from '../types'
import type { useNotes } from '../hooks/useNotes'
import { useTopicQuiz } from '../hooks/useTopicQuiz'
import { openChatGptWithPromptAsync } from '../lib/chatgpt'
import { filterNotes, noteHeading } from '../lib/notes'
import { TOPIC_SENTENCE_COUNT, topicTranslationChatGptPrompt } from '../lib/prompts'
import { PracticeChoiceModal } from './PracticeChoiceModal'
import { SearchInput } from './SearchInput'
import { TopicQuiz } from './TopicQuiz'

type Props = Pick<ReturnType<typeof useNotes>, 'notes' | 'loading' | 'error' | 'loadNotes'> & {
  isLoggedIn: boolean
}

// Grammatica: practice a grammar topic from my Notities by translating English sentences about it.
export function GrammaticaTab({ notes, loading, error, loadNotes, isLoggedIn }: Props) {
  const quiz = useTopicQuiz()
  const [picked, setPicked] = useState<Note | null>(null)
  const [search, setSearch] = useState('')
  const [clipboardHint, setClipboardHint] = useState(false)

  useEffect(() => {
    if (isLoggedIn) loadNotes()
  }, [isLoggedIn, loadNotes])

  if (!isLoggedIn) return <p className="text-sm text-gray-500">Log in om met je notities te oefenen.</p>
  if (quiz.active) return <TopicQuiz quiz={quiz} />

  const practiceWithChatGptAsync = async (note: Note) => {
    const via = await openChatGptWithPromptAsync(topicTranslationChatGptPrompt({ title: noteHeading(note), text: note.text }))
    setClipboardHint(via === 'clipboard')
  }

  const shown = filterNotes(notes, search)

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
        {shown.map(note => (
          <li key={note.id} className="border rounded-xl bg-white p-3 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="font-medium text-gray-900 truncate">{noteHeading(note)}</p>
              <p className="text-xs text-gray-500 truncate">{note.text.split('\n').find(line => line.trim() && line !== noteHeading(note))}</p>
            </div>
            <button
              onClick={() => setPicked(note)}
              className="px-4 py-2 text-sm font-medium rounded bg-teal-500 text-white hover:bg-teal-600 shrink-0"
            >
              Oefenen
            </button>
          </li>
        ))}
      </ul>
      <PracticeChoiceModal
        open={picked !== null}
        onClose={() => setPicked(null)}
        title={picked ? `Oefenen: ${noteHeading(picked)}` : ''}
        choices={picked ? [
          {
            label: 'Vertalen in de app',
            price: 'betaald',
            description: `Claude schrijft ${TOPIC_SENTENCE_COUNT} Engelse zinnen over dit onderwerp. Jij vertaalt ze één voor één door te typen of in te spreken, en Claude kijkt elke vertaling na. Kost een paar cent per sessie.`,
            onChoose: () => quiz.start(picked),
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
