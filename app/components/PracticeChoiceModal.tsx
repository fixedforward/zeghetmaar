import { useEffect, type ReactNode } from 'react'

export type PracticeChoice = {
  label: string
  price: 'gratis' | 'betaald'
  description: string
  onChoose: () => void
}

type Props = {
  open: boolean
  onClose: () => void
  title: string
  choices: PracticeChoice[]
  children?: ReactNode
}

const CHOICE = 'w-full text-left rounded-xl border border-gray-200 bg-white p-4 hover:border-blue-400 hover:bg-blue-50 transition-colors'

// "Hoe wil je oefenen?": a few explained ways to practice, each marked gratis or betaald.
export function PracticeChoiceModal({ open, onClose, title, choices, children }: Props) {
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  if (!open) return null

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="bg-white rounded-lg shadow-xl w-full max-w-lg mx-4 p-6 space-y-4 max-h-[90vh] overflow-y-auto"
        onClick={e => e.stopPropagation()}
      >
        <div className="flex justify-between items-start">
          <h2 className="font-semibold text-gray-900">{title}</h2>
          <button onClick={onClose} title="Sluiten" className="text-gray-400 hover:text-gray-600 leading-none shrink-0">✕</button>
        </div>
        {children}
        <div className="space-y-2">
          {choices.map(choice => (
            <button key={choice.label} onClick={() => { onClose(); choice.onChoose() }} className={CHOICE}>
              <span className="flex items-center justify-between gap-2">
                <span className="font-medium text-gray-900">{choice.label}</span>
                <span className={`text-xs font-medium ${choice.price === 'gratis' ? 'text-green-700' : 'text-amber-700'}`}>{choice.price}</span>
              </span>
              <span className="block mt-1 text-sm text-gray-600">{choice.description}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}
