import { useEffect, useState } from 'react'
import type { GrammarTopic } from '../types'
import type { useGrammarTopics } from '../hooks/useGrammarTopics'
import { toTopic, useTopicQuiz } from '../hooks/useTopicQuiz'
import { openChatGptWithPromptAsync } from '../lib/chatgpt'
import { filterNotes, noteHeading, noteSubtopics } from '../lib/notes'
import { ConfirmDeleteButton } from './ConfirmDeleteButton'
import { EditableText } from './EditableText'
import { TOPIC_SENTENCE_COUNT, topicTranslationChatGptPrompt } from '../lib/prompts'
import { PracticeChoiceModal } from './PracticeChoiceModal'
import { SearchInput } from './SearchInput'
import { TopicQuiz } from './TopicQuiz'

type Entry = { key: string; note: GrammarTopic; focus?: string; label: string; detail: string }

// One row per topic, or per part of a topic whose title lists several ("A, b en c"), plus the whole topic.
function topicEntries(notes: GrammarTopic[]): Entry[] {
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

type Topics = ReturnType<typeof useGrammarTopics>

type Props = Topics & { isLoggedIn: boolean }

function AddTopicForm({ topics, onDone }: { topics: Topics; onDone: () => void }) {
  const [title, setTitle] = useState('')
  const [text, setText] = useState('')

  const addAsync = async () => {
    if (!title.trim() || !text.trim()) return
    if (await topics.addTopicAsync(title.trim(), text.trim())) onDone()
  }

  return (
    <section aria-label="Onderwerp toevoegen" className="border rounded p-4 bg-gray-50 space-y-2">
      <input
        value={title}
        onChange={e => setTitle(e.target.value)}
        aria-label="Onderwerp"
        placeholder="Onderwerp, bijv. Hypothetische situaties, wensen en spijt"
        className="w-full p-2 border rounded bg-white"
      />
      <textarea
        value={text}
        onChange={e => setText(e.target.value)}
        onKeyDown={e => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) addAsync() }}
        aria-label="Uitleg"
        placeholder="De regels en voorbeelden die Claude of ChatGPT moet gebruiken (⌘/Ctrl+Enter om op te slaan)"
        rows={6}
        className="w-full p-2 border rounded bg-white"
      />
      <button
        onClick={addAsync}
        disabled={topics.saving || !title.trim() || !text.trim()}
        className="px-4 py-2 text-sm rounded bg-blue-500 text-white hover:bg-blue-600 disabled:opacity-50"
      >
        Opslaan
      </button>
    </section>
  )
}

function EditTopic({ topic, topics }: { topic: GrammarTopic; topics: Topics }) {
  return (
    <div className="px-3 pb-3 space-y-3 text-sm">
      <div>
        <span className="text-xs text-gray-400">Onderwerp</span>
        <EditableText text={topic.title} saving={topics.saving} onSave={text => topics.setTitleAsync(topic.id, text)} textClassName="text-gray-800" label="Onderwerp" />
      </div>
      <div>
        <span className="text-xs text-gray-400">Uitleg</span>
        <EditableText text={topic.text} saving={topics.saving} onSave={text => topics.setTextAsync(topic.id, text)} textClassName="text-gray-800 whitespace-pre-wrap" multiline label="Uitleg" />
      </div>
      <div className="flex justify-end">
        <ConfirmDeleteButton onDelete={() => topics.deleteTopicAsync(topic.id)} deleting={topics.saving} title="Onderwerp verwijderen" />
      </div>
    </div>
  )
}

// Grammatica: my own grammar topics, each practiced by translating English sentences that use it.
export function GrammaticaTab({ isLoggedIn, ...topics }: Props) {
  const quiz = useTopicQuiz()
  const [picked, setPicked] = useState<Entry | null>(null)
  const [search, setSearch] = useState('')
  const [clipboardHint, setClipboardHint] = useState(false)
  const [adding, setAdding] = useState(false)
  const [editing, setEditing] = useState<string | null>(null)
  const { loadTopics } = topics

  useEffect(() => {
    if (isLoggedIn) loadTopics()
  }, [isLoggedIn, loadTopics])

  if (!isLoggedIn) return <p className="text-sm text-gray-500">Log in om grammatica te oefenen.</p>
  if (quiz.active) return <TopicQuiz quiz={quiz} />

  const practiceWithChatGptAsync = async (entry: Entry) => {
    const via = await openChatGptWithPromptAsync(topicTranslationChatGptPrompt(toTopic(entry.note, entry.focus)))
    setClipboardHint(via === 'clipboard')
  }

  const shown = topicEntries(filterNotes(topics.topics, search))

  return (
    <div className="space-y-4">
      <div className="flex justify-between items-start gap-3">
        <p className="text-sm text-gray-500">
          Kies een onderwerp en vertaal {TOPIC_SENTENCE_COUNT} Engelse zinnen die precies die grammatica gebruiken.
        </p>
        <button
          onClick={() => setAdding(!adding)}
          className="px-3 py-1 text-sm bg-green-500 text-white rounded hover:bg-green-600 shrink-0"
        >
          {adding ? '✕ Sluiten' : '+ Onderwerp toevoegen'}
        </button>
      </div>
      {adding && <AddTopicForm topics={topics} onDone={() => setAdding(false)} />}
      {clipboardHint && <p className="text-sm text-amber-700">De prompt staat op je klembord: plak hem in ChatGPT met ⌘V.</p>}
      {topics.topics.length > 0 && <SearchInput value={search} onChange={setSearch} placeholder="Zoeken in onderwerpen..." />}
      {topics.loading && <p className="text-sm text-gray-400">Onderwerpen laden…</p>}
      {topics.error && <p role="alert" className="text-sm text-red-600">{topics.error}</p>}
      {!topics.loading && !topics.error && topics.topics.length === 0 && (
        <p className="text-sm text-gray-500">Nog geen onderwerpen. Voeg er een toe met de uitleg die je wilt oefenen.</p>
      )}
      <ul className="space-y-2">
        {shown.map(entry => (
          <li key={entry.key} className="border rounded-xl bg-white">
            <div className="p-3 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="font-medium text-gray-900 truncate">{entry.label}</p>
                <p className="text-xs text-gray-500 truncate">{entry.detail}</p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {!entry.focus && (
                  <button
                    onClick={() => setEditing(editing === entry.note.id ? null : entry.note.id)}
                    aria-expanded={editing === entry.note.id}
                    className="px-2 py-2 text-sm text-gray-500 hover:text-gray-800"
                  >
                    {editing === entry.note.id ? 'Sluiten' : 'Bewerken'}
                  </button>
                )}
                <button
                  onClick={() => setPicked(entry)}
                  className="px-4 py-2 text-sm font-medium rounded bg-teal-500 text-white hover:bg-teal-600"
                >
                  Oefenen
                </button>
              </div>
            </div>
            {!entry.focus && editing === entry.note.id && <EditTopic topic={entry.note} topics={topics} />}
          </li>
        ))}
      </ul>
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
            description: `Opent ChatGPT met dit onderwerp en je uitleg. ChatGPT geeft ${TOPIC_SENTENCE_COUNT} zinnen één voor één en kijkt je vertalingen na.`,
            onChoose: () => { practiceWithChatGptAsync(picked) },
          },
        ] : []}
      />
    </div>
  )
}
