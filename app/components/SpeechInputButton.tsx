import { useEffect, useRef } from 'react'
import { useSpeechInput } from '../hooks/useSpeechInput'
import { isModalOpen, isTypingTarget } from '../lib/keyboard'

type Props = {
  value: string
  onChange: (value: string) => void
  disabled?: boolean
}

// M starts or stops listening outside a text field; Ctrl+M works everywhere, also while typing in one.
export function isSpeechShortcut(e: Pick<KeyboardEvent, 'key' | 'ctrlKey' | 'metaKey' | 'altKey' | 'shiftKey' | 'repeat' | 'target'>): boolean {
  if (e.key.toLowerCase() !== 'm' || e.metaKey || e.altKey || e.shiftKey || e.repeat) return false
  return e.ctrlKey || !isTypingTarget(e.target)
}

export function SpeechInputButton({ value, onChange, disabled }: Props) {
  const baseRef = useRef('')
  const { supported, listening, error, start, stop } = useSpeechInput((text) => onChange(baseRef.current + text))

  const toggle = () => {
    if (listening) {
      stop()
      return
    }
    baseRef.current = value.trim() ? `${value.trimEnd()} ` : ''
    start()
  }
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
      <button
        type="button"
        onClick={toggle}
        disabled={!canToggle}
        aria-pressed={listening}
        title="Sneltoets: M (of Ctrl+M in een tekstveld)"
        className={`px-4 py-2 rounded border disabled:opacity-50 ${
          listening ? 'bg-red-500 text-white border-red-500 animate-pulse' : 'bg-white hover:bg-gray-50'
        }`}
      >
        {listening ? '■ Stop (M)' : '🎤 Inspreken (M)'}
      </button>
      {error && <span role="alert" className="text-xs text-red-600">{error}</span>}
    </div>
  )
}
