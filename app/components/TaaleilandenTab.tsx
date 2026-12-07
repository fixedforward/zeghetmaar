import { useEffect, useState, type ComponentProps } from 'react'
import type { LanguageIsland } from '../types'
import type { useLanguageIslands } from '../hooks/useLanguageIslands'
import { ConfirmDeleteButton } from './ConfirmDeleteButton'
import { EditableText } from './EditableText'
import { Pagination } from './Pagination'
import { SearchInput } from './SearchInput'
import { filterIslands } from '../lib/languageIslands'
import { PRACTICE_SIZE_OPTIONS, useIslandPractice } from '../hooks/useIslandPractice'
import { IslandPractice } from './IslandPractice'
import { PracticeCounter } from './PracticeCounter'

type Islands = ReturnType<typeof useLanguageIslands>

const PAGE_SIZE = 10

type Props = Islands & {
  isLoggedIn: boolean
  tracker: ComponentProps<typeof PracticeCounter>
}

function IslandCard({ island, islands }: { island: LanguageIsland; islands: Islands }) {
  const [newOption, setNewOption] = useState('')

  const addOption = async () => {
    if (!newOption.trim()) return
    if (await islands.addOptionAsync(island, newOption)) setNewOption('')
  }

  return (
    <details className="border rounded bg-white">
      <summary className="cursor-pointer p-3 flex items-center justify-between gap-2">
        <span className="font-medium text-gray-800">{island.english}</span>
        <span className="text-xs text-gray-400 shrink-0">{island.options.length} opties</span>
      </summary>
      <div className="px-3 pb-3 space-y-3">
        <div className="text-sm">
          <span className="text-xs text-gray-400">Engelse frase</span>
          <EditableText
            text={island.english}
            saving={islands.saving}
            onSave={text => islands.setEnglishAsync(island.id, text)}
            textClassName="text-gray-800"
          />
        </div>
        {island.options.length > 0
          ? (
            <ul className="space-y-1 text-sm">
              {island.options.map((option, i) => (
                <li key={`${i}-${option}`}>
                  <EditableText
                    text={option}
                    saving={islands.saving}
                    onSave={text => islands.setOptionsAsync(island.id, island.options.map((o, j) => j === i ? text : o))}
                    onDelete={() => islands.deleteOptionAsync(island, i)}
                    textClassName="text-green-700"
                  />
                </li>
              ))}
            </ul>
          )
          : <p className="text-sm text-gray-400">Nog geen opties.</p>}
        <div className="flex gap-2">
          <input
            value={newOption}
            onChange={e => setNewOption(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && addOption()}
            placeholder="Eigen optie toevoegen..."
            className="flex-1 border rounded px-2 py-1 text-sm"
          />
          <button onClick={addOption} disabled={islands.saving || !newOption.trim()} className="px-3 py-1 text-sm rounded border hover:bg-gray-50 disabled:opacity-50">
            Toevoegen
          </button>
        </div>
        <div className="flex items-center justify-between gap-2">
          <button
            onClick={() => islands.askChatGpt(island)}
            className="px-3 py-1 text-sm rounded bg-blue-500 text-white hover:bg-blue-600"
          >
            Vraag ChatGPT
          </button>
          <ConfirmDeleteButton onDelete={() => islands.deleteIslandAsync(island.id)} deleting={false} title="Taaleiland verwijderen" />
        </div>
      </div>
    </details>
  )
}

export function TaaleilandenTab({ isLoggedIn, tracker, ...islands }: Props) {
  const [english, setEnglish] = useState('')
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const [quizCopied, setQuizCopied] = useState(false)
  const practice = useIslandPractice(tracker.onCheckIn)
  const { loadIslands } = islands

  useEffect(() => {
    if (isLoggedIn) loadIslands()
  }, [isLoggedIn, loadIslands])

  if (!isLoggedIn) {
    return <p className="text-sm text-gray-500">Log in om je taaleilanden te zien.</p>
  }

  const searchedIslands = filterIslands(islands.islands, search)
  const totalPages = Math.max(1, Math.ceil(searchedIslands.length / PAGE_SIZE))
  const safePage = Math.min(page, totalPages)
  const pageIslands = searchedIslands.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE)

  const practiceCount = islands.islands.filter(i => i.options.length > 0).length

  if (practice.active) {
    return <IslandPractice practice={practice} onRestart={() => practice.start(islands.islands)} />
  }

  const quizWithChatGpt = async () => {
    setQuizCopied(await islands.quizWithChatGptAsync() === 'clipboard')
  }

  const add = async () => {
    if (!english.trim()) return
    if (await islands.addIslandAsync(english.trim())) setEnglish('')
  }

  return (
    <div className="space-y-4">
      <PracticeCounter {...tracker} />
      <p className="text-sm text-gray-500">
        Zet hier de frases die je het vaakst zegt, in het Engels. Klap er een open om je Nederlandse opties te zien, of vraag ChatGPT om meer.
      </p>
      <div className="flex gap-2">
        <input
          value={english}
          onChange={e => setEnglish(e.target.value)}
          onKeyDown={e => e.key === 'Enter' && add()}
          placeholder="Bijv. I usually work from home on Fridays"
          className="flex-1 p-2 border rounded"
        />
        <button
          onClick={add}
          disabled={islands.saving || !english.trim()}
          className="px-4 py-2 bg-blue-500 text-white rounded hover:bg-blue-600 disabled:opacity-50"
        >
          Toevoegen
        </button>
      </div>
      {islands.error && <p className="text-sm text-red-500">{islands.error}</p>}
      {islands.loading && <p className="text-sm text-gray-400">Laden...</p>}
      {practiceCount > 0 && (
        <div className="flex items-center gap-3">
          <button
            onClick={() => practice.start(islands.islands)}
            className="px-3 py-1.5 text-sm rounded bg-teal-500 text-white hover:bg-teal-600"
          >
            Oefenen ({Math.min(practice.size, practiceCount)} willekeurige)
          </button>
          <label className="flex items-center gap-1.5 text-xs text-gray-500">
            Aantal
            <select
              value={String(practice.size)}
              onChange={e => practice.setSize(Number(e.target.value))}
              className="border rounded px-1.5 py-0.5 text-xs bg-white text-gray-700"
            >
              {PRACTICE_SIZE_OPTIONS.map(option => (
                <option key={option} value={String(option)}>{option === Infinity ? 'alle' : option}</option>
              ))}
            </select>
          </label>
          <button
            onClick={quizWithChatGpt}
            className="px-3 py-1.5 text-sm rounded bg-blue-500 text-white hover:bg-blue-600"
          >
            Overhoren met ChatGPT
          </button>
          {quizCopied && <span className="text-xs text-gray-500">Prompt gekopieerd, plak met ⌘V</span>}
        </div>
      )}
      {islands.islands.length > 0 && (
        <SearchInput
          value={search}
          onChange={value => { setSearch(value); setPage(1) }}
          placeholder="Zoeken op Engelse frase of Nederlandse optie..."
        />
      )}
      {!islands.loading && islands.islands.length === 0 && <p className="text-sm text-gray-400">Nog geen taaleilanden.</p>}
      {islands.islands.length > 0 && searchedIslands.length === 0 && (
        <p className="text-sm text-gray-400">Geen taaleilanden gevonden voor &quot;{search}&quot;.</p>
      )}
      <div className="space-y-2">
        {pageIslands.map(island => <IslandCard key={island.id} island={island} islands={islands} />)}
      </div>
      <Pagination page={safePage} totalPages={totalPages} onPageChange={setPage} />
    </div>
  )
}
