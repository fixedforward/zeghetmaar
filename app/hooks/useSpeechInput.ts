import { useCallback, useEffect, useRef, useState } from 'react'
import {
  getSpeechRecognition,
  speechErrorMessage,
  transcriptFrom,
  type SpeechRecognitionLike,
} from '../lib/speechRecognition'

export function useSpeechInput(onText: (text: string) => void, lang = 'nl-NL') {
  const [supported] = useState(() => getSpeechRecognition() !== null)
  const [listening, setListening] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null)
  const onTextRef = useRef(onText)
  onTextRef.current = onText

  useEffect(() => () => recognitionRef.current?.abort(), [])

  const start = useCallback(() => {
    const Recognition = getSpeechRecognition()
    if (!Recognition || recognitionRef.current) return

    const recognition = new Recognition()
    recognition.lang = lang
    recognition.continuous = false
    recognition.interimResults = true
    recognition.onresult = (event) => onTextRef.current(transcriptFrom(event.results))
    recognition.onerror = (event) => {
      if (event.error === 'aborted') return
      console.error('[useSpeechInput]', event.error)
      setError(speechErrorMessage(event.error))
    }
    recognition.onend = () => {
      recognitionRef.current = null
      setListening(false)
    }

    recognitionRef.current = recognition
    setError(null)
    setListening(true)
    recognition.start()
  }, [lang])

  const stop = useCallback(() => recognitionRef.current?.stop(), [])

  return { supported, listening, error, start, stop }
}
