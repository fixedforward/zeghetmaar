import { useEffect, useRef } from 'react'
import { useSpeechInput } from '../hooks/useSpeechInput'
import { isModalOpen, isTypingTarget } from '../lib/keyboard'

type Props = {
  onChange: (value: string) => void
  disabled?: boolean
}

// M starts or stops listening outside a text field; Ctrl+M works everywhere, also while typing in one.
export function isSpeechShortcut(e: Pick<KeyboardEvent, 'key' | 'ctrlKey' | 'metaKey' | 'altKey' | 'shiftKey' | 'repeat' | 'target'>): boolean {
  if (e.key.toLowerCase() !== 'm' || e.metaKey || e.altKey || e.shiftKey || e.repeat) return false
  return e.ctrlKey || !isTypingTarget(e.target)
}

// Start clears the field and listens until Stop; speaking again makes the sentence anew.
export function SpeechInputButton({ onChange, disabled }: Props) {
  const { supported, listening, error, start, stop } = useSpeechInput(onChange)

  const begin = () => {
    if (listening) return
    onChange('')
    start()
  }
  const toggle = () => (listening ? stop() : begin())
  const toggleRef = useRef(toggle)
  toggleRef.current = toggle

  const canToggle = supported && (!disabled || listening)
  useEffect(() => {
    if (!canToggle) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (!isSpeechShortcut(e) || isModalOpen()) return
      e.preventDefault()
      toggleRef.current()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [canToggle])

  if (!supported) return null

  return (
    <div className="flex flex-col items-start gap-1">
      <div className="flex gap-2" title="Sneltoets: M (of Ctrl+M in een tekstveld)">
        <button
          type="button"
          onClick={begin}
          disabled={disabled || listening}
          className={`px-4 py-2 rounded border disabled:opacity-50 ${
            listening ? 'bg-red-500 text-white border-red-500 animate-pulse' : 'bg-white hover:bg-gray-50'
          }`}
        >
          {listening ? '🎤 Luistert…' : '🎤 Start (M)'}
        </button>
        <button
          type="button"
          onClick={stop}
          disabled={!listening}
          className="px-4 py-2 rounded border bg-white hover:bg-gray-50 disabled:opacity-50"
        >
          ■ Stop (M)
        </button>
      </div>
      {error && <span role="alert" className="text-xs text-red-600">{error}</span>}
    </div>
  )
}
