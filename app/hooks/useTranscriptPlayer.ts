import { useCallback, useEffect, useRef, useState } from 'react'
import type { HardToHearPhrase, ListeningLesson } from '../types'
import { findActiveCueIndex, findCueIndexByText, sentencesAroundCues, transcriptText } from '../lib/srt'
import { buildChatGptExplainUrl, openChatGptInBackground, openChatGptWithPromptAsync } from '../lib/chatgpt'
import { listeningComprehensionPrompt } from '../lib/prompts'
import { isModalOpen, isTypingTarget } from '../lib/keyboard'

const CONTEXT_SENTENCES = 3
export const SKIP_SECONDS = 5
export const JUMP_INTERVAL_SECONDS = 5 * 60
export const SEGMENT_PADDING_SECONDS = 2
// timeupdate fires about every 250 ms, so normal playback passes a segment's end by less than this;
// a bigger jump past it is a seek, which shouldn't pause.
const SEGMENT_END_TOLERANCE_SECONDS = 1

export function useTranscriptPlayer(folderId: string, fileId: string) {
  const mediaRef = useRef<HTMLVideoElement>(null)
  const subtitleTrackRef = useRef<TextTrack | null>(null)
  // Where playSegment should pause; null when playing normally.
  const segmentEndRef = useRef<number | null>(null)
  const [comprehensionPasteHint, setComprehensionPasteHint] = useState(false)
  const [lesson, setLesson] = useState<ListeningLesson | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [activeIndex, setActiveIndex] = useState(-1)
  const [subtitlesOn, setSubtitlesOn] = useState(false)
  const [duration, setDuration] = useState(0)

  useEffect(() => {
    let cancelled = false
    setError(null)
    setLesson(null)
    setActiveIndex(-1)
    setDuration(0)
    fetch(`/api/luisteren/lessons/${encodeURIComponent(folderId)}?file=${encodeURIComponent(fileId)}`)
      .then(async res => {
        const data = await res.json().catch(() => ({}))
        if (!res.ok) throw new Error(data.error || 'Kon les niet laden.')
        if (!cancelled) setLesson(data)
      })
      .catch((err: Error) => {
        console.error('[useTranscriptPlayer]', err.message)
        if (!cancelled) setError(err.message)
      })
    return () => { cancelled = true }
  }, [folderId, fileId])

  // A track added with addTextTrack can't be removed, only disabled, so the cleanup disables it
  // (otherwise React's double effect run in dev shows every subtitle twice).
  useEffect(() => {
    const media = mediaRef.current
    if (!media || !lesson?.cues.length) return
    const track = media.addTextTrack('subtitles', 'Nederlands', 'nl')
    for (const cue of lesson.cues) track.addCue(new VTTCue(cue.start, cue.end, cue.text))
    subtitleTrackRef.current = track
    return () => {
      track.mode = 'disabled'
      subtitleTrackRef.current = null
    }
  }, [lesson])

  useEffect(() => {
    if (subtitleTrackRef.current) subtitleTrackRef.current.mode = subtitlesOn ? 'showing' : 'hidden'
  }, [lesson, subtitlesOn])

  const toggleSubtitles = useCallback(() => setSubtitlesOn(on => !on), [])

  const syncActiveCue = useCallback(() => {
    const media = mediaRef.current
    if (!lesson || !media) return
    setActiveIndex(findActiveCueIndex(lesson.cues, media.currentTime))
    const segmentEnd = segmentEndRef.current
    if (segmentEnd !== null && media.currentTime >= segmentEnd) {
      segmentEndRef.current = null
      if (media.currentTime < segmentEnd + SEGMENT_END_TOLERANCE_SECONDS) media.pause()
    }
  }, [lesson])

  const syncDuration = useCallback(() => {
    setDuration(mediaRef.current?.duration ?? 0)
  }, [])

  const seekTo = useCallback((seconds: number) => {
    const media = mediaRef.current
    if (!media) return
    segmentEndRef.current = null
    media.currentTime = seconds
    media.play().catch((err: Error) => console.error('[useTranscriptPlayer]', err.message))
  }, [])

  // Plays from 2 s before start to 2 s after end, then pauses.
  const playSegment = useCallback((start: number, end: number) => {
    seekTo(Math.max(0, start - SEGMENT_PADDING_SECONDS))
    segmentEndRef.current = end + SEGMENT_PADDING_SECONDS
  }, [seekTo])

  // Lines saved before the end time was stored have the start of the line before them, so
  // their own subtitle line (same text, nearest to that time) gives the real start and end.
  const playHardToHear = useCallback((phrase: HardToHearPhrase) => {
    if (phrase.endSeconds !== undefined) {
      playSegment(phrase.seconds, phrase.endSeconds)
      return
    }
    const cue = lesson?.cues[findCueIndexByText(lesson.cues, phrase.text, phrase.seconds)]
    if (cue) playSegment(cue.start, cue.end)
    else playSegment(phrase.seconds, phrase.seconds)
  }, [lesson, playSegment])

  // The subtitle lines just before and after a saved line, to read it in context.
  const linesAround = useCallback((phrase: HardToHearPhrase) => {
    const cues = lesson?.cues ?? []
    const index = findCueIndexByText(cues, phrase.text, phrase.seconds)
    if (index < 0) return {}
    return { before: cues[index - 1]?.text, after: cues[index + 1]?.text }
  }, [lesson])

  const togglePlay = useCallback(() => {
    const media = mediaRef.current
    if (!media) return
    if (media.paused) media.play().catch((err: Error) => console.error('[useTranscriptPlayer]', err.message))
    else media.pause()
  }, [])

  const pause = useCallback(() => mediaRef.current?.pause(), [])

  // step -1 = previous subtitle, 1 = next. The highlight moves right away, so pressing again
  // before the video catches up goes one further instead of to the same line.
  const seekToCueBy = useCallback((step: number) => {
    if (!lesson?.cues.length) return
    const index = Math.min(lesson.cues.length - 1, Math.max(0, activeIndex + step))
    setActiveIndex(index)
    seekTo(lesson.cues[index].start)
  }, [lesson, activeIndex, seekTo])

  const skipBy = useCallback((seconds: number) => {
    const media = mediaRef.current
    if (!media) return
    segmentEndRef.current = null
    media.currentTime = Math.max(0, media.currentTime + seconds)
  }, [])

  // Space = play/pause, a or ← = 5 s back, d or → = 5 s forward; not while typing in a field,
  // using a shortcut like ⌘A, or with a modal (e.g. "Frase toevoegen") open.
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || isTypingTarget(e.target) || isModalOpen()) return
      const key = e.key.toLowerCase()
      if (key === 'a' || key === 'arrowleft') skipBy(-SKIP_SECONDS)
      else if (key === 'd' || key === 'arrowright') skipBy(SKIP_SECONDS)
      else if (key === ' ') {
        if (!e.repeat) togglePlay()
      } else return
      // Otherwise Space also scrolls the page or clicks a focused button, and the native
      // controls of a focused video would handle Space and the arrows a second time.
      e.preventDefault()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [skipBy, togglePlay])

  const contextAroundCues = useCallback((firstCue: number, lastCue: number) =>
    lesson ? sentencesAroundCues(lesson.cues, firstCue, lastCue, CONTEXT_SENTENCES) : undefined, [lesson])

  // Asks about the line's whole sentence(s), since a line often stops mid-sentence.
  const explainCueInChatGpt = useCallback((index: number) => {
    if (!lesson) return
    const sentence = sentencesAroundCues(lesson.cues, index, index, 0)
    openChatGptInBackground(buildChatGptExplainUrl(sentence, contextAroundCues(index, index)))
  }, [lesson, contextAroundCues])

  const checkComprehensionInChatGptAsync = async (): Promise<void> => {
    if (!lesson) return
    try {
      const how = await openChatGptWithPromptAsync(listeningComprehensionPrompt(lesson.name, transcriptText(lesson.cues)))
      setComprehensionPasteHint(how === 'clipboard')
    } catch (err) {
      console.error('[useTranscriptPlayer]', (err as Error).message)
    }
  }

  return {
    comprehensionPasteHint,
    checkComprehensionInChatGptAsync,
    mediaRef, lesson, error, activeIndex, subtitlesOn, duration,
    syncActiveCue, syncDuration, seekTo, playSegment, playHardToHear, linesAround, seekToCueBy, togglePlay, pause, skipBy, toggleSubtitles, contextAroundCues, explainCueInChatGpt,
  }
}
