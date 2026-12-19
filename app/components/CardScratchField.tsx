import { useState } from 'react'
import { SpeechInputButton } from './SpeechInputButton'

type Props = {
  revealed: boolean
  onReveal: () => void
  speech?: boolean
}

// A free text field on a card, just to write down what you think the answer is. It isn't
// checked; Enter flips the card and leaves the field, so 1/2 work again right away.
// With `speech`, a 🎤 button fills it with what you say.
export function CardScratchField({ revealed, onReveal, speech = false }: Props) {
  const [text, setText] = useState('')
  const field = (
    <textarea
      value={text}
      onChange={e => setText(e.target.value)}
      onKeyDown={e => {
        if (e.key !== 'Enter' || e.shiftKey) return
        e.preventDefault()
        e.currentTarget.blur()
        onReveal()
      }}
      readOnly={revealed}
      rows={speech ? 3 : 2}
      placeholder={revealed ? '' : `${speech ? 'Spreek in of typ' : 'Typ'} hier je antwoord (optioneel) — Enter draait de kaart om`}
      className={`w-full p-2 border rounded text-sm ${revealed ? 'bg-gray-50 text-gray-600' : ''}`}
    />
  )
  if (!speech) return field

  return (
    <div className="flex gap-2 items-start">
      <div className="flex-1">{field}</div>
      <SpeechInputButton value={text} onChange={setText} disabled={revealed} />
    </div>
  )
}
