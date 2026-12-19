import { describe, it, expect, afterEach } from 'vitest'
import { getSpeechRecognition, speechErrorMessage, transcriptFrom } from '../lib/speechRecognition'

const result = (transcript: string, isFinal = true) => Object.assign([{ transcript }], { isFinal })

describe('getSpeechRecognition', () => {
  afterEach(() => {
    delete (window as unknown as Record<string, unknown>).SpeechRecognition
    delete (window as unknown as Record<string, unknown>).webkitSpeechRecognition
  })

  it('is null when the browser has no speech recognition', () => {
    expect(getSpeechRecognition()).toBeNull()
  })

  it('uses the prefixed webkit version (Safari, Chrome)', () => {
    class Fake {}
    ;(window as unknown as Record<string, unknown>).webkitSpeechRecognition = Fake

    expect(getSpeechRecognition()).toBe(Fake)
  })
})

describe('transcriptFrom', () => {
  it('joins every result, final or not, with single spaces', () => {
    expect(transcriptFrom([result('Ik ben gisteren '), result(' naar de markt', false)])).toBe(
      'Ik ben gisteren naar de markt',
    )
  })

  it('is empty when nothing was heard', () => {
    expect(transcriptFrom([])).toBe('')
  })
})

describe('speechErrorMessage', () => {
  it('explains a blocked microphone and silence in Dutch', () => {
    expect(speechErrorMessage('not-allowed')).toBe('Geen toegang tot de microfoon.')
    expect(speechErrorMessage('no-speech')).toBe('Niets gehoord, probeer het nog eens.')
    expect(speechErrorMessage('iets-anders')).toBe('Spraakherkenning mislukt.')
  })
})
