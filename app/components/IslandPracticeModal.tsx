import { useId } from 'react'
import { PRACTICE_SIZE_OPTIONS } from '../hooks/useIslandPractice'
import { CHATGPT_QUIZ_ISLAND_COUNT } from '../lib/languageIslands'
import { PracticeChoiceModal } from './PracticeChoiceModal'

type Props = {
  open: boolean
  onClose: () => void
  size: number
  onSizeChange: (size: number) => void
  onClassic: () => void
  onScenarioQuiz: () => void
  onChatGptQuiz: () => void
}

export function IslandPracticeModal({ open, onClose, size, onSizeChange, onClassic, onScenarioQuiz, onChatGptQuiz }: Props) {
  const sizeId = useId()

  return (
    <PracticeChoiceModal
      open={open}
      onClose={onClose}
      title="Hoe wil je oefenen?"
      choices={[
        {
          label: 'Klassiek oefenen',
          price: 'gratis',
          description: 'Flitskaarten: je ziet de Engelse frase en zegt hem binnen 10 seconden in het Nederlands. Daarna zie je je opties en geef je jezelf fout of goed.',
          onChoose: onClassic,
        },
        {
          label: 'Overhoren met een scenario',
          price: 'betaald',
          description: 'Claude schetst een situatie in het Nederlands, jij antwoordt door te typen of in te spreken, en Claude kijkt het na. Kost een paar cent per sessie.',
          onChoose: onScenarioQuiz,
        },
        {
          label: 'Overhoren met ChatGPT ↗',
          price: 'gratis',
          description: `Opent ChatGPT met ${CHATGPT_QUIZ_ISLAND_COUNT} willekeurige taaleilanden. ChatGPT stelt de vragen en kijkt na. Het aantal hierboven geldt hier niet.`,
          onChoose: onChatGptQuiz,
        },
      ]}
    >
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
    </PracticeChoiceModal>
  )
}
