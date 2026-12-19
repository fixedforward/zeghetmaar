import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, act } from '@testing-library/react'
import { SpeechInputButton } from '../components/SpeechInputButton'
import type { SpeechRecognitionLike } from '../lib/speechRecognition'

let recognizers: FakeRecognition[] = []

class FakeRecognition implements SpeechRecognitionLike {
  lang = ''
  continuous = true
  interimResults = false
  onresult: SpeechRecognitionLike['onresult'] = null
  onerror: SpeechRecognitionLike['onerror'] = null
  onend: SpeechRecognitionLike['onend'] = null
  start = vi.fn()
  stop = vi.fn(() => this.onend?.())
  abort = vi.fn()

  constructor() {
    recognizers.push(this)
  }

  hear(...transcripts: string[]) {
    this.onresult?.({ results: transcripts.map((transcript) => Object.assign([{ transcript }], { isFinal: false })) })
  }
}

const win = window as unknown as Record<string, unknown>

describe('SpeechInputButton', () => {
  beforeEach(() => {
    recognizers = []
    win.webkitSpeechRecognition = FakeRecognition
  })

  afterEach(() => {
    delete win.webkitSpeechRecognition
  })

  it('is hidden when the browser cannot recognize speech', () => {
    delete win.webkitSpeechRecognition
    const { container } = render(<SpeechInputButton value="" onChange={() => {}} />)

    expect(container).toBeEmptyDOMElement()
  })

  it('listens in Dutch and puts what I say in the field as I talk', () => {
    const onChange = vi.fn()
    render(<SpeechInputButton value="" onChange={onChange} />)

    fireEvent.click(screen.getByRole('button', { name: '🎤 Inspreken (M)' }))
    const recognition = recognizers[0]
    expect(recognition.lang).toBe('nl-NL')
    expect(recognition.interimResults).toBe(true)
    expect(recognition.start).toHaveBeenCalledTimes(1)

    act(() => recognition.hear('ik ben gisteren'))
    act(() => recognition.hear('ik ben gisteren', 'naar de markt gegaan'))

    expect(onChange).toHaveBeenLastCalledWith('ik ben gisteren naar de markt gegaan')
  })

  it('adds to text already in the field instead of replacing it', () => {
    const onChange = vi.fn()
    render(<SpeechInputButton value="Hallo." onChange={onChange} />)

    fireEvent.click(screen.getByRole('button', { name: '🎤 Inspreken (M)' }))
    act(() => recognizers[0].hear('hoe gaat het'))

    expect(onChange).toHaveBeenLastCalledWith('Hallo. hoe gaat het')
  })

  it('Stop ends listening and the button goes back to Inspreken', () => {
    render(<SpeechInputButton value="" onChange={() => {}} />)

    fireEvent.click(screen.getByRole('button', { name: '🎤 Inspreken (M)' }))
    fireEvent.click(screen.getByRole('button', { name: '■ Stop (M)' }))

    expect(recognizers[0].stop).toHaveBeenCalledTimes(1)
    expect(screen.getByRole('button', { name: '🎤 Inspreken (M)' })).toBeInTheDocument()
  })

  it('M starts and stops listening, but not while typing in a field', () => {
    render(<><textarea aria-label="veld" /><SpeechInputButton value="" onChange={() => {}} /></>)

    fireEvent.keyDown(screen.getByLabelText('veld'), { key: 'm' })
    expect(recognizers).toHaveLength(0)

    fireEvent.keyDown(window, { key: 'm' })
    expect(recognizers[0].start).toHaveBeenCalledTimes(1)
    expect(screen.getByRole('button', { name: '■ Stop (M)' })).toBeInTheDocument()

    fireEvent.keyDown(window, { key: 'M' })
    expect(recognizers[0].stop).toHaveBeenCalledTimes(1)
  })

  it('Ctrl+M works while typing in a field', () => {
    render(<><textarea aria-label="veld" /><SpeechInputButton value="" onChange={() => {}} /></>)

    fireEvent.keyDown(screen.getByLabelText('veld'), { key: 'm', ctrlKey: true })

    expect(recognizers[0].start).toHaveBeenCalledTimes(1)
  })

  it('ignores M with ⌘, Alt or Shift, and while disabled', () => {
    const { rerender } = render(<SpeechInputButton value="" onChange={() => {}} />)

    fireEvent.keyDown(window, { key: 'm', metaKey: true })
    fireEvent.keyDown(window, { key: 'm', altKey: true })
    fireEvent.keyDown(window, { key: 'M', shiftKey: true })
    rerender(<SpeechInputButton value="" onChange={() => {}} disabled />)
    fireEvent.keyDown(window, { key: 'm' })

    expect(recognizers).toHaveLength(0)
  })

  it('shows a Dutch error when the microphone is blocked', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    render(<SpeechInputButton value="" onChange={() => {}} />)

    fireEvent.click(screen.getByRole('button', { name: '🎤 Inspreken (M)' }))
    act(() => {
      recognizers[0].onerror?.({ error: 'not-allowed' })
      recognizers[0].onend?.()
    })

    expect(screen.getByRole('alert')).toHaveTextContent('Geen toegang tot de microfoon.')
  })
})
