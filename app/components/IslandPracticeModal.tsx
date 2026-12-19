import { useEffect, useId } from 'react'
import { PRACTICE_SIZE_OPTIONS } from '../hooks/useIslandPractice'
import { CHATGPT_QUIZ_ISLAND_COUNT } from '../lib/languageIslands'

type Props = {
  open: boolean
  onClose: () => void
  size: number
  onSizeChange: (size: number) => void
  onClassic: () => void
  onScenarioQuiz: () => void
  onChatGptQuiz: () => void
}

const CHOICE = 'w-full text-left rounded-xl border border-gray-200 bg-white p-4 hover:border-blue-400 hover:bg-blue-50 transition-colors'

// Picks how to practice the Taaleilanden: classic cards, Claude scenarios (paid) or ChatGPT (free).
export function IslandPracticeModal({ open, onClose, size, onSizeChange, onClassic, onScenarioQuiz, onChatGptQuiz }: Props) {
  const sizeId = useId()

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  if (!open) return null

  const choose = (start: () => void) => {
    onClose()
    start()
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Hoe wil je oefenen?"
        className="bg-white rounded-lg shadow-xl w-full max-w-lg mx-4 p-6 space-y-4 max-h-[90vh] overflow-y-auto"
        onClick={e => e.stopPropagation()}
      >
        <div className="flex justify-between items-start">
          <h2 className="font-semibold text-gray-900">Hoe wil je oefenen?</h2>
          <button onClick={onClose} title="Sluiten" className="text-gray-400 hover:text-gray-600 leading-none shrink-0">✕</button>
        </div>

        <div className="flex items-center gap-2 text-sm text-gray-700">
          <label htmlFor={sizeId}>Aantal taaleilanden per sessie</label>
          <select
            id={sizeId}
            value={String(size)}
            onChange={e => onSizeChange(Number(e.target.value))}
            className="border rounded px-2 py-1 text-sm bg-white text-gray-700"
          >
            {PRACTICE_SIZE_OPTIONS.map(option => (
              <option key={option} value={String(option)}>{option === Infinity ? 'alle' : option}</option>
            ))}
          </select>
        </div>

        <div className="space-y-2">
          <button onClick={() => choose(onClassic)} className={CHOICE}>
            <span className="flex items-center justify-between gap-2">
              <span className="font-medium text-gray-900">Klassiek oefenen</span>
              <span className="text-xs font-medium text-green-700">gratis</span>
            </span>
            <span className="block mt-1 text-sm text-gray-600">
              Flitskaarten: je ziet de Engelse frase en zegt hem binnen 10 seconden in het Nederlands. Daarna zie je je opties en geef je jezelf fout of goed.
            </span>
          </button>
          <button onClick={() => choose(onScenarioQuiz)} className={CHOICE}>
            <span className="flex items-center justify-between gap-2">
              <span className="font-medium text-gray-900">Overhoren met een scenario</span>
              <span className="text-xs font-medium text-amber-700">betaald</span>
            </span>
            <span className="block mt-1 text-sm text-gray-600">
              Claude schetst een situatie in het Nederlands, jij antwoordt door te typen of in te spreken, en Claude kijkt het na. Kost een paar cent per sessie.
            </span>
          </button>
          <button onClick={() => choose(onChatGptQuiz)} className={CHOICE}>
            <span className="flex items-center justify-between gap-2">
              <span className="font-medium text-gray-900">Overhoren met ChatGPT ↗</span>
              <span className="text-xs font-medium text-green-700">gratis</span>
            </span>
            <span className="block mt-1 text-sm text-gray-600">
              Opent ChatGPT met {CHATGPT_QUIZ_ISLAND_COUNT} willekeurige taaleilanden. ChatGPT stelt de vragen en kijkt na. Het aantal hierboven geldt hier niet.
            </span>
          </button>
        </div>
      </div>
    </div>
  )
}
