import { useRef } from 'react'
import { useSpeechInput } from '../hooks/useSpeechInput'

type Props = {
  value: string
  onChange: (value: string) => void
  disabled?: boolean
}

export function SpeechInputButton({ value, onChange, disabled }: Props) {
  const baseRef = useRef('')
  const { supported, listening, error, start, stop } = useSpeechInput((text) => onChange(baseRef.current + text))

  if (!supported) return null

  const handleClick = () => {
    if (listening) {
      stop()
      return
    }
    baseRef.current = value.trim() ? `${value.trimEnd()} ` : ''
    start()
  }

  return (
    <div className="flex flex-col items-start gap-1">
      <button
        type="button"
        onClick={handleClick}
        disabled={disabled && !listening}
        aria-pressed={listening}
        className={`px-4 py-2 rounded border disabled:opacity-50 ${
          listening ? 'bg-red-500 text-white border-red-500 animate-pulse' : 'bg-white hover:bg-gray-50'
        }`}
      >
        {listening ? '■ Stop' : '🎤 Inspreken'}
      </button>
      {error && <span role="alert" className="text-xs text-red-600">{error}</span>}
    </div>
  )
}
