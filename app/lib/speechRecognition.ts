// TypeScript's DOM types don't include the Web Speech API's recognition part yet.
export type SpeechRecognitionResultLike = ArrayLike<{ transcript: string }> & { isFinal: boolean }

export type SpeechRecognitionEventLike = { results: ArrayLike<SpeechRecognitionResultLike> }

export type SpeechRecognitionErrorEventLike = { error: string }

export type SpeechRecognitionLike = {
  lang: string
  continuous: boolean
  interimResults: boolean
  onresult: ((event: SpeechRecognitionEventLike) => void) | null
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null
  onend: (() => void) | null
  start: () => void
  stop: () => void
  abort: () => void
}

type SpeechRecognitionConstructor = new () => SpeechRecognitionLike

export function getSpeechRecognition(): SpeechRecognitionConstructor | null {
  if (typeof window === 'undefined') return null
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionConstructor
    webkitSpeechRecognition?: SpeechRecognitionConstructor
  }
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null
}

export function transcriptFrom(results: ArrayLike<SpeechRecognitionResultLike>): string {
  return Array.from(results, (result) => result[0]?.transcript ?? '')
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim()
}

export function speechErrorMessage(error: string): string {
  if (error === 'not-allowed' || error === 'service-not-allowed') return 'Geen toegang tot de microfoon.'
  if (error === 'no-speech') return 'Niets gehoord, probeer het nog eens.'
  if (error === 'network') return 'Spraakherkenning heeft internet nodig.'
  return 'Spraakherkenning mislukt.'
}
